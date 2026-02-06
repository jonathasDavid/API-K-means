/**
 * Fetch Worker - Carregamento sequencial de cidades via REST API
 * Usa paginação baseada em offset/limit
 * Busca de 10 em 10 conforme requisito do professor
 */

/**
 * Faz requisição REST para a API GeoDB (via proxy)
 */
const fetchCitiesPage = async (apiUrl, limit, offset) => {
  const queryParams = new URLSearchParams({
    limit: limit.toString(),
    offset: offset.toString()
  });

  const response = await fetch(`${apiUrl}?${queryParams}`);

  if (!response.ok) {
    throw new Error(`Erro na API: ${response.status}`);
  }

  return response.json();
};

/**
 * Aguarda um tempo antes de continuar (para respeitar rate limit)
 */
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Handler principal do worker
 * Carrega páginas sequencialmente usando offset
 */
self.onmessage = async (e) => {
  const { apiUrl, limit, targetCount } = e.data;
  const allCities = [];
  let offset = 0;
  let pageCount = 0;
  let totalAvailable = Infinity;
  
  try {
    while (allCities.length < targetCount && offset < totalAvailable) {
      // Delay para respeitar rate limit da API (1 req/seg no plano básico)
      if (pageCount > 0) {
        await delay(1100);
      }
      
      const result = await fetchCitiesPage(apiUrl, limit, offset);
      
      if (result.errors) {
        throw new Error(result.errors[0].message);
      }
      
      // Atualizar total disponível
      if (result.metadata?.totalCount) {
        totalAvailable = result.metadata.totalCount;
      }
      
      if (result.data && result.data.length > 0) {
        // Mapear para formato consistente
        const cities = result.data.map(place => ({
          id: String(place.id),
          name: place.name || place.city,
          latitude: place.latitude,
          longitude: place.longitude,
          population: place.population || 0,
          country: place.country || 'Desconhecido'
        }));
        
        allCities.push(...cities);
        offset += limit;
        pageCount++;
        
        // Enviar progresso para o main thread
        self.postMessage({
          type: 'progress',
          count: cities.length,
          total: allCities.length,
          page: pageCount
        });
      } else {
        break;
      }
    }
    
    // Enviar resultado final
    self.postMessage({
      type: 'complete',
      cities: allCities.slice(0, targetCount)
    });
    
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error.message
    });
  }
};