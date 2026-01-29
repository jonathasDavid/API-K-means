/**
 * Aplicação Principal - API Geo Cidades
 * Consumo assíncrono, Web Workers e K-means paralelizado
 */

// ==================== CONFIGURAÇÃO ====================
// Para uso LOCAL: deixe como localhost
// Para uso em REDE: troque pelo seu IP do Radmin VPN (ex: 'http://26.123.45.67:3000')
const API_BASE_URL = 'http://localhost:3000';
const ITEMS_PER_PAGE = 10;

// ==================== ESTADO DA APLICAÇÃO ====================
// Usando closure para encapsular estado (evita variáveis globais mutáveis)
const createState = () => {
  let state = {
    currentOffset: 0,
    totalCount: 0,
    selectedCities: [],
    allCities: [],
    isLoadingAll: false
  };

  return {
    get: (key) => state[key],
    set: (key, value) => {
      state = { ...state, [key]: value };
    },
    getState: () => ({ ...state })
  };
};

const appState = createState();

// ==================== FUNÇÕES PURAS (UTILITÁRIOS) ====================

/**
 * Formata população para exibição
 */
const formatPopulation = (pop) => {
  if (pop >= 1000000) return `${(pop / 1000000).toFixed(1)}M`;
  if (pop >= 1000) return `${(pop / 1000).toFixed(1)}K`;
  return pop.toString();
};

/**
 * Cria HTML de um card de cidade
 */
const createCityCardHTML = (city, isSelected = false) => {
  const buttonClass = isSelected ? 'btn-remove' : 'btn-select';
  const buttonText = isSelected ? 'Remover' : 'Selecionar';
  const buttonAction = isSelected ? 'remove' : 'select';

  return `
    <div class="city-card" data-id="${city.id}">
      <div class="city-info">
        <div class="city-name">${city.name}</div>
        <div class="city-details">
          ${city.country} | Pop: ${formatPopulation(city.population)} | 
          Lat: ${city.latitude.toFixed(2)}, Lon: ${city.longitude.toFixed(2)}
        </div>
      </div>
      <button class="${buttonClass}" data-action="${buttonAction}" data-id="${city.id}">
        ${buttonText}
      </button>
    </div>
  `;
};

// ==================== FUNÇÕES ASSÍNCRONAS (API) ====================

/**
 * Busca cidades da API de forma assíncrona
 */
const fetchCities = async (params = {}) => {
  const queryParams = new URLSearchParams({
    offset: params.offset || 0,
    limit: params.limit || ITEMS_PER_PAGE,
    ...params
  });

  const response = await fetch(`${API_BASE_URL}/geo/cities?${queryParams}`);
  
  if (!response.ok) {
    throw new Error(`Erro na API: ${response.status}`);
  }

  return response.json();
};

/**
 * Busca metadata da API
 */
const fetchMetadata = async () => {
  const response = await fetch(`${API_BASE_URL}/geo/metadata`);
  return response.json();
};

// ==================== FUNÇÕES DE RENDERIZAÇÃO ====================

/**
 * Renderiza lista de cidades no painel de resultados
 */
const renderCitiesList = (cities) => {
  const container = document.getElementById('cities-list');
  const selectedIds = appState.get('selectedCities').map(c => c.id);
  
  container.innerHTML = cities
    .map(city => createCityCardHTML(city, selectedIds.includes(city.id)))
    .join('');
};

/**
 * Renderiza cidades selecionadas
 */
const renderSelectedCities = () => {
  const container = document.getElementById('selected-list');
  const selected = appState.get('selectedCities');
  
  document.getElementById('selected-count').textContent = `${selected.length} cidades`;
  
  container.innerHTML = selected.length > 0
    ? selected.map(city => createCityCardHTML(city, true)).join('')
    : '<p style="color: #95a5a6; text-align: center;">Nenhuma cidade selecionada</p>';
};

/**
 * Atualiza informações de paginação
 */
const updatePagination = () => {
  const offset = appState.get('currentOffset');
  const total = appState.get('totalCount');
  const currentPage = Math.floor(offset / ITEMS_PER_PAGE) + 1;
  const totalPages = Math.ceil(total / ITEMS_PER_PAGE);

  document.getElementById('page-info').textContent = `Página ${currentPage} de ${totalPages}`;
  document.getElementById('btn-prev').disabled = offset === 0;
  document.getElementById('btn-next').disabled = offset + ITEMS_PER_PAGE >= total;
};

/**
 * Mostra/esconde loading
 */
const setLoading = (isLoading) => {
  document.getElementById('loading').style.display = isLoading ? 'block' : 'none';
  document.getElementById('cities-list').style.opacity = isLoading ? '0.5' : '1';
};

// ==================== HANDLERS DE EVENTOS ====================

/**
 * Carrega e exibe cidades
 */
const loadCities = async () => {
  setLoading(true);
  
  try {
    const namePrefix = document.getElementById('search-name').value;

    const result = await fetchCities({
      offset: appState.get('currentOffset'),
      limit: ITEMS_PER_PAGE,
      namePrefix: namePrefix || undefined
    });

    appState.set('totalCount', result.metadata.totalCount);
    renderCitiesList(result.data);
    updatePagination();
  } catch (error) {
    console.error('Erro ao carregar cidades:', error);
    document.getElementById('cities-list').innerHTML = 
      `<p style="color: red;">Erro ao carregar cidades. Verifique se a API está rodando.</p>`;
  } finally {
    setLoading(false);
  }
};

/**
 * Handler para selecionar/remover cidade
 */
const handleCityAction = (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const action = button.dataset.action;
  const cityId = button.dataset.id;
  const selected = appState.get('selectedCities');

  if (action === 'select') {
    // Buscar cidade na lista atual ou em allCities
    const citiesList = document.getElementById('cities-list');
    const cityCard = citiesList.querySelector(`[data-id="${cityId}"]`);
    
    if (cityCard) {
      const cityName = cityCard.querySelector('.city-name').textContent;
      const cityDetails = cityCard.querySelector('.city-details').textContent;
      
      // Extrair dados do card (forma simplificada)
      const cityData = { id: cityId, name: cityName, details: cityDetails };
      
      // Buscar dados completos da API se necessário
      fetchCityAndSelect(cityId);
    }
  } else if (action === 'remove') {
    appState.set('selectedCities', selected.filter(c => c.id !== cityId));
    renderSelectedCities();
    loadCities(); // Atualizar lista principal para refletir mudança
  }
};

/**
 * Busca cidade por ID e adiciona à seleção
 */
const fetchCityAndSelect = async (cityId) => {
  try {
    const response = await fetch(`${API_BASE_URL}/geo/cities/${cityId}`);
    const result = await response.json();
    
    if (result.data) {
      const selected = appState.get('selectedCities');
      if (!selected.find(c => c.id === cityId)) {
        appState.set('selectedCities', [...selected, result.data]);
        renderSelectedCities();
        loadCities();
      }
    }
  } catch (error) {
    console.error('Erro ao buscar cidade:', error);
  }
};

/**
 * Navegar para página anterior
 */
const prevPage = () => {
  const offset = appState.get('currentOffset');
  if (offset > 0) {
    appState.set('currentOffset', offset - ITEMS_PER_PAGE);
    loadCities();
  }
};

/**
 * Navegar para próxima página
 */
const nextPage = () => {
  const offset = appState.get('currentOffset');
  const total = appState.get('totalCount');
  if (offset + ITEMS_PER_PAGE < total) {
    appState.set('currentOffset', offset + ITEMS_PER_PAGE);
    loadCities();
  }
};

/**
 * Buscar com filtros
 */
const search = () => {
  appState.set('currentOffset', 0);
  loadCities();
};

/**
 * Limpar seleção
 */
const clearSelection = () => {
  appState.set('selectedCities', []);
  renderSelectedCities();
  loadCities();
};

// ==================== WEB WORKERS - CARREGAMENTO PARALELO ====================

/**
 * Carrega todas as cidades usando Web Workers
 */
const loadAllCitiesParallel = async () => {
  const statusEl = document.getElementById('kmeans-status');
  const progressContainer = document.getElementById('progress-container');
  const progressFill = document.getElementById('progress-fill');
  const progressText = document.getElementById('progress-text');
  const btnLoadAll = document.getElementById('btn-load-all');
  const btnRunKmeans = document.getElementById('btn-run-kmeans');

  btnLoadAll.disabled = true;
  progressContainer.style.display = 'flex';
  statusEl.textContent = 'Obtendo informações do dataset...';

  try {
    // Obter total de cidades
    const metadata = await fetchMetadata();
    const totalCities = metadata.totalCities;
    const totalPages = Math.ceil(totalCities / 100); // 100 por página para carregar mais rápido

    statusEl.textContent = `Carregando ${totalCities} cidades com Web Workers...`;

    // Criar workers
    const NUM_WORKERS = 4;
    const workers = [];
    const results = [];
    let completedWorkers = 0;
    let loadedCities = 0;

    // Dividir páginas entre workers (forma intercalada para não seguir ordem)
    const pageDistribution = Array.from({ length: NUM_WORKERS }, () => []);
    for (let i = 0; i < totalPages; i++) {
      pageDistribution[i % NUM_WORKERS].push(i);
    }

    return new Promise((resolve, reject) => {
      for (let i = 0; i < NUM_WORKERS; i++) {
        const worker = new Worker('workers/fetchWorker.js');
        workers.push(worker);

        worker.onmessage = (e) => {
          if (e.data.type === 'progress') {
            loadedCities += e.data.count;
            const progress = Math.round((loadedCities / totalCities) * 100);
            progressFill.style.width = `${progress}%`;
            progressText.textContent = `${progress}%`;
          } else if (e.data.type === 'complete') {
            results.push(...e.data.cities);
            completedWorkers++;

            if (completedWorkers === NUM_WORKERS) {
              // Todos os workers terminaram
              appState.set('allCities', results);
              statusEl.textContent = `✅ ${results.length} cidades carregadas com sucesso!`;
              btnRunKmeans.disabled = false;
              workers.forEach(w => w.terminate());
              resolve(results);
            }
          } else if (e.data.type === 'error') {
            reject(new Error(e.data.message));
          }
        };

        worker.onerror = (error) => {
          reject(error);
        };

        // Enviar páginas para o worker
        worker.postMessage({
          pages: pageDistribution[i],
          baseUrl: API_BASE_URL,
          limit: 100
        });
      }
    });
  } catch (error) {
    statusEl.textContent = `❌ Erro: ${error.message}`;
    btnLoadAll.disabled = false;
    progressContainer.style.display = 'none';
  }
};

// ==================== K-MEANS ====================

/**
 * Executa algoritmo K-means paralelizado
 */
const runKmeans = async () => {
  const k = parseInt(document.getElementById('num-clusters').value);
  const cities = appState.get('allCities');
  const statusEl = document.getElementById('kmeans-status');
  const clustersSection = document.getElementById('clusters-section');
  const btnRunKmeans = document.getElementById('btn-run-kmeans');

  if (cities.length === 0) {
    statusEl.textContent = '⚠️ Carregue as cidades primeiro!';
    return;
  }

  if (k < 2 || k > 20) {
    statusEl.textContent = '⚠️ K deve estar entre 2 e 20';
    return;
  }

  btnRunKmeans.disabled = true;
  statusEl.textContent = 'Iniciando K-means paralelizado...';

  try {
    const worker = new Worker('workers/kmeansWorker.js');

    worker.onmessage = (e) => {
      if (e.data.type === 'iteration') {
        statusEl.textContent = `Iteração ${e.data.iteration}...`;
      } else if (e.data.type === 'complete') {
        const clusters = e.data.clusters;
        statusEl.textContent = `✅ K-means concluído! ${e.data.iterations} iterações.`;
        renderClusters(clusters, cities);
        clustersSection.style.display = 'block';
        worker.terminate();
        btnRunKmeans.disabled = false;
      }
    };

    worker.onerror = (error) => {
      statusEl.textContent = `❌ Erro no K-means: ${error.message}`;
      btnRunKmeans.disabled = false;
    };

    // Normalizar dados antes de enviar
    const normalizedCities = normalizeCities(cities);

    worker.postMessage({
      cities: normalizedCities,
      k: k,
      maxIterations: 100
    });
  } catch (error) {
    statusEl.textContent = `❌ Erro: ${error.message}`;
    btnRunKmeans.disabled = false;
  }
};

/**
 * Normaliza dados das cidades para K-means
 */
const normalizeCities = (cities) => {
  const lats = cities.map(c => c.latitude);
  const lons = cities.map(c => c.longitude);
  const pops = cities.map(c => c.population);

  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const minPop = Math.min(...pops), maxPop = Math.max(...pops);

  return cities.map(city => ({
    ...city,
    normalizedLat: (city.latitude - minLat) / (maxLat - minLat || 1),
    normalizedLon: (city.longitude - minLon) / (maxLon - minLon || 1),
    normalizedPop: (city.population - minPop) / (maxPop - minPop || 1)
  }));
};

/**
 * Renderiza clusters na interface
 */
const renderClusters = (assignments, cities) => {
  const container = document.getElementById('clusters-container');
  const clusterMap = new Map();

  // Agrupar cidades por cluster
  assignments.forEach((clusterId, index) => {
    if (!clusterMap.has(clusterId)) {
      clusterMap.set(clusterId, []);
    }
    clusterMap.set(clusterId, [...clusterMap.get(clusterId), cities[index]]);
  });

  // Cores para os clusters
  const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', 
                  '#1abc9c', '#e67e22', '#34495e', '#16a085', '#c0392b'];

  let html = '';
  clusterMap.forEach((clusterCities, clusterId) => {
    const color = colors[clusterId % colors.length];
    const avgLat = (clusterCities.reduce((sum, c) => sum + c.latitude, 0) / clusterCities.length).toFixed(2);
    const avgLon = (clusterCities.reduce((sum, c) => sum + c.longitude, 0) / clusterCities.length).toFixed(2);
    const avgPop = formatPopulation(clusterCities.reduce((sum, c) => sum + c.population, 0) / clusterCities.length);

    html += `
      <div class="cluster-card" style="border-left-color: ${color}">
        <h3>Cluster ${clusterId + 1} (${clusterCities.length} cidades)</h3>
        <div class="centroid-info">
          Centróide: Lat ${avgLat}, Lon ${avgLon}, Pop média: ${avgPop}
        </div>
        <div class="cluster-cities">
          ${clusterCities.slice(0, 20).map(c => `<span>${c.name}</span>`).join('')}
          ${clusterCities.length > 20 ? `<span>... +${clusterCities.length - 20} cidades</span>` : ''}
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
};

// ==================== INICIALIZAÇÃO ====================

const init = () => {
  // Event listeners
  document.getElementById('btn-search').addEventListener('click', search);
  document.getElementById('btn-prev').addEventListener('click', prevPage);
  document.getElementById('btn-next').addEventListener('click', nextPage);
  document.getElementById('btn-clear-selected').addEventListener('click', clearSelection);
  document.getElementById('btn-load-all').addEventListener('click', loadAllCitiesParallel);
  document.getElementById('btn-run-kmeans').addEventListener('click', runKmeans);

  // Delegação de eventos para botões de cidade
  document.getElementById('cities-list').addEventListener('click', handleCityAction);
  document.getElementById('selected-list').addEventListener('click', handleCityAction);

  // Enter no campo de busca
  document.getElementById('search-name').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') search();
  });

  // Carregar cidades iniciais
  loadCities();
  renderSelectedCities();
};

// Iniciar quando DOM estiver pronto
document.addEventListener('DOMContentLoaded', init);
