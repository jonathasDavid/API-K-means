/**
 * Fetch Worker - Worker PARALELO para carregamento de cidades via REST API
 * Cada instância recebe um subconjunto de offsets (páginas) para buscar.
 * Comunica com o Main Thread via protocolo de fila centralizada:
 *   Worker → Main: 'requestFetch' (pede permissão para buscar)
 *   Main → Worker: 'fetchApproved' (permissão concedida, respeitando rate limit)
 *   Worker → Main: 'pageResult' (resultado de uma página)
 *   Worker → Main: 'workerComplete' (todas as páginas deste worker processadas)
 *   Main → Worker: 'stop' (abortar — alvo atingido)
 */

let workerId = -1;
let apiUrl = '';
let limit = 10;
let assignedOffsets = [];
let currentIndex = 0;
let stopped = false;

/**
 * Faz requisição REST para a API GeoDB (via proxy)
 */
const fetchCitiesPage = async (url, lim, offset) => {
  const params = new URLSearchParams({
    limit: lim.toString(),
    offset: offset.toString()
  });
  const response = await fetch(`${url}?${params}`);
  if (!response.ok) {
    throw new Error(`Erro na API: ${response.status}`);
  }
  return response.json();
};

/**
 * Solicita a próxima página ao Main Thread ou sinaliza conclusão
 */
const requestNextOrComplete = () => {
  if (stopped) return;

  if (currentIndex < assignedOffsets.length) {
    // Pede permissão ao Main Thread para buscar a próxima página
    self.postMessage({
      type: 'requestFetch',
      workerId,
      offset: assignedOffsets[currentIndex]
    });
  } else {
    // Todas as páginas atribuídas a este worker foram processadas
    self.postMessage({
      type: 'workerComplete',
      workerId
    });
  }
};

/**
 * Handler principal — protocolo de comunicação com Main Thread
 */
self.onmessage = async (e) => {
  const msg = e.data;

  switch (msg.type) {
    case 'init':
      // Configuração inicial: recebe ID, URL, limite e lista de offsets
      workerId = msg.workerId;
      apiUrl = msg.apiUrl;
      limit = msg.limit;
      assignedOffsets = msg.offsets;
      currentIndex = 0;
      stopped = false;

      // Solicitar permissão para a primeira página
      requestNextOrComplete();
      break;

    case 'fetchApproved':
      // Permissão concedida pelo Main Thread — executar o fetch
      if (stopped) return;

      try {
        const offset = assignedOffsets[currentIndex];
        const result = await fetchCitiesPage(apiUrl, limit, offset);

        let totalAvailable = null;
        if (result.metadata?.totalCount) {
          totalAvailable = result.metadata.totalCount;
        }

        if (result.data && result.data.length > 0) {
          const cities = result.data.map(place => ({
            id: String(place.id),
            name: place.name || place.city,
            latitude: place.latitude,
            longitude: place.longitude,
            population: place.population || 0,
            country: place.country || 'Desconhecido'
          }));

          self.postMessage({
            type: 'pageResult',
            workerId,
            cities,
            offset,
            totalAvailable
          });
        } else {
          // Página vazia
          self.postMessage({
            type: 'pageResult',
            workerId,
            cities: [],
            offset,
            totalAvailable
          });
        }

        // Avançar para próximo offset
        currentIndex++;
        requestNextOrComplete();

      } catch (error) {
        self.postMessage({
          type: 'error',
          workerId,
          message: error.message,
          offset: assignedOffsets[currentIndex]
        });
        // Tentar próximo offset mesmo com erro
        currentIndex++;
        requestNextOrComplete();
      }
      break;

    case 'stop':
      // Main Thread mandou parar (alvo atingido)
      stopped = true;
      break;
  }
};