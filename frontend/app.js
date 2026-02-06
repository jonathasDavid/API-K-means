/**
 * Aplicação Principal - GeoDB Cities API
 * Consumo assíncrono via GraphQL, Web Workers e K-means paralelizado
 */

// ==================== CONFIGURAÇÃO ====================
const API_BASE_URL = 'http://localhost:3000';
const GEODB_REST_URL = `${API_BASE_URL}/geodb/cities-proxy`;
const ITEMS_PER_PAGE = 10;

// ==================== ESTADO DA APLICAÇÃO ====================
const createState = () => {
  let state = {
    currentPage: 0,  // Começa em 0 (nenhuma página carregada)
    totalCount: 0,
    selectedCities: [],
    allCities: [],
    lastLoadedCities: [], // Cidades da página atual (para re-render local)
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

// ==================== PERSISTÊNCIA LOCALSTORAGE ====================

const STORAGE_KEY = 'selectedCities';
const ALL_CITIES_KEY = 'allCitiesData';

const saveToLocalStorage = (cities) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cities));
  } catch (error) {
    console.error('Erro ao salvar no localStorage:', error);
  }
};

const loadFromLocalStorage = () => {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Erro ao carregar do localStorage:', error);
    return [];
  }
};

const saveAllCitiesToStorage = (cities) => {
  try {
    localStorage.setItem(ALL_CITIES_KEY, JSON.stringify(cities));
  } catch (error) {
    console.error('Erro ao salvar cidades (pode ser muito grande):', error);
  }
};

const loadAllCitiesFromStorage = () => {
  try {
    const data = localStorage.getItem(ALL_CITIES_KEY);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error('Erro ao carregar cidades:', error);
    return null;
  }
};

// ==================== FUNÇÕES PURAS (UTILITÁRIOS) ====================

const formatPopulation = (pop) => {
  if (!pop) return 'N/A';
  if (pop >= 1000000) return `${(pop / 1000000).toFixed(1)}M`;
  if (pop >= 1000) return `${(pop / 1000).toFixed(1)}K`;
  return pop.toString();
};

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
          Lat: ${city.latitude?.toFixed(2) || 'N/A'}, Lon: ${city.longitude?.toFixed(2) || 'N/A'}
        </div>
      </div>
      <button class="${buttonClass}" data-action="${buttonAction}" data-id="${city.id}">
        ${buttonText}
      </button>
    </div>
  `;
};

// ==================== FUNÇÕES ASSÍNCRONAS (API REST) ====================

const fetchCities = async (params = {}) => {
  const limit = params.limit || ITEMS_PER_PAGE;
  const offset = params.offset || 0;
  const namePrefix = params.namePrefix || '';

  const queryParams = new URLSearchParams({
    limit: limit.toString(),
    offset: offset.toString(),
    ...(namePrefix && { namePrefix })
  });

  const response = await fetch(`${GEODB_REST_URL}?${queryParams}`);
  
  if (!response.ok) {
    throw new Error(`Erro na API: ${response.status}`);
  }

  const result = await response.json();

  if (result.errors) {
    throw new Error(result.errors[0].message);
  }

  // Mapear para formato consistente
  const cities = (result.data || []).map(place => ({
    id: String(place.id),
    name: place.name || place.city,
    latitude: place.latitude,
    longitude: place.longitude,
    population: place.population || 0,
    country: place.country || 'Desconhecido'
  }));

  const totalCount = result.metadata?.totalCount || 0;

  return {
    data: cities,
    metadata: {
      totalCount: totalCount,
      currentOffset: offset,
      hasNextPage: (offset + limit) < totalCount
    }
  };
};

// ==================== FUNÇÕES DE RENDERIZAÇÃO ====================

const renderCitiesList = (cities) => {
  const container = document.getElementById('cities-list');
  const selectedIds = appState.get('selectedCities').map(c => c.id);
  
  container.innerHTML = cities
    .map(city => createCityCardHTML(city, selectedIds.includes(city.id)))
    .join('');
};

const renderSelectedCities = () => {
  const container = document.getElementById('selected-list');
  const selected = appState.get('selectedCities');
  
  document.getElementById('selected-count').textContent = `${selected.length} cidades`;
  
  container.innerHTML = selected.length > 0
    ? selected.map(city => createCityCardHTML(city, true)).join('')
    : '<p style="color: #95a5a6; text-align: center;">Nenhuma cidade selecionada</p>';
};

const updatePagination = () => {
  const currentPage = appState.get('currentPage');
  const total = appState.get('totalCount');
  const totalPages = Math.ceil(total / ITEMS_PER_PAGE);

  // Se não há cidades carregadas, mostrar estado inicial
  if (total === 0) {
    document.getElementById('page-info').textContent = 'Página 0 de 0';
    document.getElementById('btn-prev').disabled = true;
    document.getElementById('btn-next').disabled = true;
    return;
  }

  document.getElementById('page-info').textContent = `Página ${currentPage} de ${totalPages}`;
  document.getElementById('btn-prev').disabled = currentPage === 1;
  document.getElementById('btn-next').disabled = currentPage >= totalPages;
};

const setLoading = (isLoading) => {
  document.getElementById('loading').style.display = isLoading ? 'block' : 'none';
  document.getElementById('cities-list').style.opacity = isLoading ? '0.5' : '1';
};

// ==================== HANDLERS DE EVENTOS ====================

const loadCities = async () => {
  setLoading(true);
  
  try {
    const namePrefix = document.getElementById('search-name').value;
    const currentPage = appState.get('currentPage');
    const offset = (currentPage - 1) * ITEMS_PER_PAGE;

    const result = await fetchCities({
      offset: offset,
      limit: ITEMS_PER_PAGE,
      namePrefix: namePrefix || undefined
    });

    appState.set('totalCount', result.metadata.totalCount);
    appState.set('lastLoadedCities', result.data);
    
    renderCitiesList(result.data);
    updatePagination();
  } catch (error) {
    console.error('Erro ao carregar cidades:', error);
    document.getElementById('cities-list').innerHTML = 
      `<p style="color: red;">Erro ao carregar cidades: ${error.message}</p>`;
  } finally {
    setLoading(false);
  }
};

/**
 * Re-renderiza a lista de cidades atual sem chamar a API novamente.
 * Usado ao selecionar/remover para atualizar os botões.
 */
const refreshCitiesList = () => {
  const cities = appState.get('lastLoadedCities');
  if (cities.length > 0) {
    renderCitiesList(cities);
  }
};

const handleCityAction = (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const action = button.dataset.action;
  const cityId = button.dataset.id;
  const selected = appState.get('selectedCities');

  if (action === 'select') {
    const citiesList = document.getElementById('cities-list');
    const cityCard = citiesList.querySelector(`[data-id="${cityId}"]`);
    
    if (cityCard) {
      const cityName = cityCard.querySelector('.city-name').textContent;
      const cityDetails = cityCard.querySelector('.city-details').textContent;
      
      // Extrair dados do card
      const cityData = { 
        id: cityId, 
        name: cityName, 
        details: cityDetails,
        latitude: parseFloat(cityDetails.match(/Lat: ([\d.-]+)/)?.[1]) || 0,
        longitude: parseFloat(cityDetails.match(/Lon: ([\d.-]+)/)?.[1]) || 0,
        population: 0,
        country: cityDetails.split('|')[0].trim()
      };
      
      if (!selected.find(c => c.id === cityId)) {
        const newSelected = [...selected, cityData];
        appState.set('selectedCities', newSelected);
        saveToLocalStorage(newSelected);
        renderSelectedCities();
        refreshCitiesList();
      }
    }
  } else if (action === 'remove') {
    const newSelected = selected.filter(c => c.id !== cityId);
    appState.set('selectedCities', newSelected);
    saveToLocalStorage(newSelected);
    renderSelectedCities();
    refreshCitiesList();
  }
};

/**
 * Busca as primeiras 10 cidades (página 1)
 * Chamado quando o usuário clica no botão "Buscar Cidades"
 */
const fetchFirstPage = () => {
  // Reset completo da paginação
  appState.set('currentPage', 1);
  loadCities();
};

const prevPage = () => {
  const currentPage = appState.get('currentPage');
  if (currentPage > 1) {
    appState.set('currentPage', currentPage - 1);
    loadCities();
  }
};

const nextPage = () => {
  const currentPage = appState.get('currentPage');
  const totalPages = Math.ceil(appState.get('totalCount') / ITEMS_PER_PAGE);
  if (currentPage < totalPages) {
    appState.set('currentPage', currentPage + 1);
    loadCities();
  }
};

const search = () => {
  // Reset paginação ao buscar
  appState.set('currentPage', 1);
  loadCities();
};

const clearSelection = () => {
  appState.set('selectedCities', []);
  saveToLocalStorage([]);
  renderSelectedCities();
  refreshCitiesList();
};

// ==================== STATUS DA MEMÓRIA ====================

const updateMemoryStatus = () => {
  const statusEl = document.getElementById('memory-status');
  const cities = appState.get('allCities');
  const btnSalvar = document.getElementById('btn-salvar');
  const btnLixo = document.getElementById('btn-lixo');
  const btnRunKmeans = document.getElementById('btn-run-kmeans');
  
  if (cities.length > 0) {
    statusEl.className = 'json-status exists';
    statusEl.innerHTML = `✅ <strong>${cities.length}</strong> cidades na memória`;
    btnSalvar.disabled = false;
    btnLixo.disabled = false;
    btnRunKmeans.disabled = false;
  } else {
    statusEl.className = 'json-status not-exists';
    statusEl.innerHTML = `⚠️ Nenhuma cidade na memória. Use "Iniciar" ou "Carregar".`;
    btnSalvar.disabled = true;
    btnLixo.disabled = true;
    btnRunKmeans.disabled = true;
  }
};

// ==================== INICIAR (Baixar da API → Memória) — 4 Workers Paralelos ====================

const iniciarDownload = async () => {
  const statusEl = document.getElementById('kmeans-status');
  const progressContainer = document.getElementById('progress-container');
  const progressFill = document.getElementById('progress-fill');
  const progressText = document.getElementById('progress-text');
  const btnIniciar = document.getElementById('btn-iniciar');

  btnIniciar.disabled = true;
  progressContainer.style.display = 'flex';

  const NUM_WORKERS = 4;
  const TARGET_CITIES = 10000;
  const BATCH_SIZE = 10; // Buscar de 10 em 10 (requisito do professor)
  const RATE_LIMIT_DELAY = 1100; // 1.1s entre requisições (rate limit da API)
  const totalPages = Math.ceil(TARGET_CITIES / BATCH_SIZE);

  statusEl.textContent = `Iniciando ${NUM_WORKERS} Workers paralelos para baixar ${TARGET_CITIES} cidades (10 em 10)...`;

  // ───── Distribuir offsets entre os Workers (intercalados) ─────
  // Worker 0: offsets [0, 40, 80, 120, ...]
  // Worker 1: offsets [10, 50, 90, 130, ...]
  // Worker 2: offsets [20, 60, 100, 140, ...]
  // Worker 3: offsets [30, 70, 110, 150, ...]
  const workerOffsets = Array.from({ length: NUM_WORKERS }, () => []);
  for (let page = 0; page < totalPages; page++) {
    workerOffsets[page % NUM_WORKERS].push(page * BATCH_SIZE);
  }

  const workers = [];
  const allCities = [];
  let completedWorkers = 0;
  let totalAvailable = Infinity;
  let finished = false;

  // ───── Fila centralizada (respeita rate limit da API) ─────
  const fetchQueue = [];
  let isProcessingQueue = false;

  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  const processQueue = async () => {
    if (isProcessingQueue) return;
    isProcessingQueue = true;

    while (fetchQueue.length > 0 && !finished) {
      const { workerId: wId } = fetchQueue.shift();
      // Aprovar a requisição — o Worker pode buscar agora
      workers[wId].postMessage({ type: 'fetchApproved' });
      // Aguardar rate limit antes de aprovar a próxima
      await delay(RATE_LIMIT_DELAY);
    }

    isProcessingQueue = false;
  };

  // ───── Lógica principal com Promise ─────
  return new Promise((resolve) => {
    const finalize = () => {
      if (finished) return;
      finished = true;

      const finalCities = allCities.slice(0, TARGET_CITIES);
      appState.set('allCities', finalCities);

      statusEl.textContent = `✅ ${finalCities.length} cidades baixadas com ${NUM_WORKERS} Workers paralelos!`;
      updateMemoryStatus();

      btnIniciar.disabled = false;
      progressContainer.style.display = 'none';

      // Parar e terminar todos os workers
      workers.forEach(w => {
        w.postMessage({ type: 'stop' });
        w.terminate();
      });

      resolve(finalCities);
    };

    // ───── Criar os 4 Workers ─────
    for (let i = 0; i < NUM_WORKERS; i++) {
      const worker = new Worker('workers/fetchWorker.js');
      workers.push(worker);

      worker.onmessage = (e) => {
        const msg = e.data;

        switch (msg.type) {
          case 'requestFetch':
            // Worker pede permissão — entrar na fila centralizada
            fetchQueue.push({ workerId: msg.workerId });
            processQueue();
            break;

          case 'pageResult':
            // Worker completou uma página
            if (msg.cities.length > 0) {
              allCities.push(...msg.cities);
            }

            if (msg.totalAvailable) {
              totalAvailable = msg.totalAvailable;
            }

            // Atualizar progresso
            const effectiveTarget = Math.min(TARGET_CITIES, totalAvailable);
            const progress = Math.min(Math.round((allCities.length / effectiveTarget) * 100), 100);
            progressFill.style.width = `${progress}%`;
            progressText.textContent = `${progress}% (${allCities.length} cidades)`;
            statusEl.textContent = `Worker ${msg.workerId + 1} → offset ${msg.offset} | Total: ${allCities.length} cidades`;

            // Verificar se atingiu o alvo
            if (allCities.length >= TARGET_CITIES) {
              finalize();
            }
            break;

          case 'workerComplete':
            completedWorkers++;
            statusEl.textContent = `Worker ${msg.workerId + 1} finalizado (${completedWorkers}/${NUM_WORKERS})`;

            // Se todos os workers terminaram, finalizar
            if (completedWorkers === NUM_WORKERS) {
              finalize();
            }
            break;

          case 'error':
            console.error(`Worker ${msg.workerId + 1} erro no offset ${msg.offset}:`, msg.message);
            statusEl.textContent = `⚠️ Worker ${msg.workerId + 1} erro no offset ${msg.offset}: ${msg.message}`;
            break;
        }
      };

      worker.onerror = (error) => {
        console.error(`Worker ${i + 1} erro geral:`, error.message);
      };
    }

    // ───── Inicializar todos os Workers com seus offsets ─────
    for (let i = 0; i < NUM_WORKERS; i++) {
      workers[i].postMessage({
        type: 'init',
        workerId: i,
        apiUrl: GEODB_REST_URL,
        limit: BATCH_SIZE,
        offsets: workerOffsets[i]
      });
    }
  }).catch(error => {
    console.error('Erro ao baixar cidades:', error);
    btnIniciar.disabled = false;
    progressContainer.style.display = 'none';
  });
};

// ==================== SALVAR (Memória → Arquivo JSON) ====================

const salvarParaJson = () => {
  const cities = appState.get('allCities');
  
  if (cities.length === 0) {
    alert('Nenhuma cidade na memória. Use "Iniciar" ou "Carregar" primeiro.');
    return;
  }

  const dataStr = JSON.stringify(cities, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = `cidades_${cities.length}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  document.getElementById('kmeans-status').textContent = 
    `💾 JSON salvo: ${cities.length} cidades exportadas para arquivo.`;
};

// ==================== CARREGAR (Arquivo JSON → Memória) ====================

const carregarDeJson = () => {
  document.getElementById('file-input-json').click();
};

const handleFileLoad = (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const statusEl = document.getElementById('kmeans-status');
  statusEl.textContent = `Lendo arquivo ${file.name}...`;

  const reader = new FileReader();
  
  reader.onload = (e) => {
    try {
      const cities = JSON.parse(e.target.result);
      
      if (!Array.isArray(cities)) {
        throw new Error('O arquivo JSON deve conter um array de cidades.');
      }
      
      appState.set('allCities', cities);
      statusEl.textContent = `✅ ${cities.length} cidades carregadas do arquivo "${file.name}" para a memória!`;
      updateMemoryStatus();
    } catch (error) {
      statusEl.textContent = `❌ Erro ao ler JSON: ${error.message}`;
    }
  };
  
  reader.onerror = () => {
    statusEl.textContent = `❌ Erro ao ler o arquivo.`;
  };
  
  reader.readAsText(file);
  
  // Limpar input para permitir carregar o mesmo arquivo novamente
  event.target.value = '';
};

// ==================== LIXO (Limpar Memória) ====================

const limparMemoria = () => {
  appState.set('allCities', []);
  
  const statusEl = document.getElementById('kmeans-status');
  statusEl.textContent = '🗑️ Memória limpa!';
  
  // Esconder resultados do K-means
  const clustersSection = document.getElementById('clusters-section');
  if (clustersSection) clustersSection.style.display = 'none';
  
  updateMemoryStatus();
};

// ==================== K-MEANS COM K WORKERS ====================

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
  statusEl.textContent = `Iniciando K-means com ${k} workers (1 por cluster)...`;

  try {
    // Normalizar dados
    const normalizedCities = normalizeCities(cities);
    
    // Inicializar centroides (K-means++)
    const centroids = initializeCentroids(normalizedCities, k);
    
    // Executar K-means paralelo com K workers
    const result = await runParallelKmeans(normalizedCities, centroids, k, 100);
    
    statusEl.textContent = `✅ K-means concluído! ${result.iterations} iterações com ${k} workers paralelos.`;
    renderClusters(result.assignments, cities);
    clustersSection.style.display = 'block';
    btnRunKmeans.disabled = false;
    
  } catch (error) {
    statusEl.textContent = `❌ Erro: ${error.message}`;
    btnRunKmeans.disabled = false;
  }
};

/**
 * Normaliza dados das cidades para K-means
 */
const normalizeCities = (cities) => {
  const lats = cities.map(c => c.latitude || 0);
  const lons = cities.map(c => c.longitude || 0);
  const pops = cities.map(c => c.population || 0);

  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const minPop = Math.min(...pops), maxPop = Math.max(...pops);

  return cities.map((city, index) => ({
    ...city,
    index,
    normalizedLat: (lats[index] - minLat) / (maxLat - minLat || 1),
    normalizedLon: (lons[index] - minLon) / (maxLon - minLon || 1),
    normalizedPop: (pops[index] - minPop) / (maxPop - minPop || 1)
  }));
};

/**
 * Inicializa centroides usando K-means++
 */
const initializeCentroids = (cities, k) => {
  const centroids = [];
  
  // Primeiro centróide aleatório
  const firstIndex = Math.floor(Math.random() * cities.length);
  centroids.push({
    lat: cities[firstIndex].normalizedLat,
    lon: cities[firstIndex].normalizedLon,
    pop: cities[firstIndex].normalizedPop
  });
  
  // Selecionar demais centroides com probabilidade proporcional à distância
  while (centroids.length < k) {
    const distances = cities.map(city => {
      const minDist = Math.min(...centroids.map(c => 
        Math.sqrt(
          Math.pow(city.normalizedLat - c.lat, 2) +
          Math.pow(city.normalizedLon - c.lon, 2) +
          Math.pow(city.normalizedPop - c.pop, 2)
        )
      ));
      return minDist * minDist;
    });
    
    const totalDist = distances.reduce((sum, d) => sum + d, 0);
    let random = Math.random() * totalDist;
    
    for (let i = 0; i < cities.length; i++) {
      random -= distances[i];
      if (random <= 0) {
        centroids.push({
          lat: cities[i].normalizedLat,
          lon: cities[i].normalizedLon,
          pop: cities[i].normalizedPop
        });
        break;
      }
    }
  }
  
  return centroids;
};

/**
 * Executa K-means paralelo com K workers
 * Cada worker processa um cluster
 */
const runParallelKmeans = async (cities, initialCentroids, k, maxIterations) => {
  let centroids = [...initialCentroids];
  let assignments = new Array(cities.length).fill(0);
  let iteration = 0;
  let converged = false;

  const statusEl = document.getElementById('kmeans-status');

  while (iteration < maxIterations && !converged) {
    statusEl.textContent = `Iteração ${iteration + 1}/${maxIterations} com ${k} workers...`;
    
    // FASE 1: Atribuição paralela - cada worker calcula distâncias para seu centróide
    const workerResults = await Promise.all(
      centroids.map((centroid, clusterId) => 
        runClusterWorker(cities, centroid, clusterId)
      )
    );

    // Combinar resultados - cada cidade vai para o cluster com menor distância
    const newAssignments = cities.map((_, cityIndex) => {
      let minDist = Infinity;
      let bestCluster = 0;
      
      workerResults.forEach((result, clusterId) => {
        if (result.distances[cityIndex] < minDist) {
          minDist = result.distances[cityIndex];
          bestCluster = clusterId;
        }
      });
      
      return bestCluster;
    });

    // FASE 2: Recalcular centroides
    const newCentroids = [];
    for (let i = 0; i < k; i++) {
      const clusterCities = cities.filter((_, index) => newAssignments[index] === i);
      
      if (clusterCities.length > 0) {
        newCentroids.push({
          lat: clusterCities.reduce((sum, c) => sum + c.normalizedLat, 0) / clusterCities.length,
          lon: clusterCities.reduce((sum, c) => sum + c.normalizedLon, 0) / clusterCities.length,
          pop: clusterCities.reduce((sum, c) => sum + c.normalizedPop, 0) / clusterCities.length
        });
      } else {
        newCentroids.push(centroids[i]);
      }
    }

    // Verificar convergência
    converged = centroids.every((c, i) => {
      const dist = Math.sqrt(
        Math.pow(c.lat - newCentroids[i].lat, 2) +
        Math.pow(c.lon - newCentroids[i].lon, 2) +
        Math.pow(c.pop - newCentroids[i].pop, 2)
      );
      return dist < 0.0001;
    });

    centroids = newCentroids;
    assignments = newAssignments;
    iteration++;
  }

  return { assignments, iterations: iteration, converged };
};

/**
 * Executa um worker para calcular distâncias de todas as cidades a um centróide
 */
const runClusterWorker = (cities, centroid, clusterId) => {
  return new Promise((resolve, reject) => {
    const worker = new Worker('workers/kmeansWorker.js');
    
    worker.onmessage = (e) => {
      if (e.data.type === 'distances') {
        worker.terminate();
        resolve({
          clusterId,
          distances: e.data.distances
        });
      } else if (e.data.type === 'error') {
        worker.terminate();
        reject(new Error(e.data.message));
      }
    };
    
    worker.onerror = (error) => {
      worker.terminate();
      reject(error);
    };
    
    worker.postMessage({
      type: 'calculateDistances',
      cities: cities.map(c => ({
        normalizedLat: c.normalizedLat,
        normalizedLon: c.normalizedLon,
        normalizedPop: c.normalizedPop
      })),
      centroid,
      clusterId
    });
  });
};

/**
 * Renderiza clusters na interface
 */
const renderClusters = (assignments, cities) => {
  const container = document.getElementById('clusters-container');
  const clusterMap = new Map();

  assignments.forEach((clusterId, index) => {
    if (!clusterMap.has(clusterId)) {
      clusterMap.set(clusterId, []);
    }
    clusterMap.set(clusterId, [...clusterMap.get(clusterId), cities[index]]);
  });

  const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', 
                  '#1abc9c', '#e67e22', '#34495e', '#16a085', '#c0392b',
                  '#8e44ad', '#27ae60', '#d35400', '#2c3e50', '#f1c40f',
                  '#7f8c8d', '#c0392b', '#2980b9', '#16a085', '#8e44ad'];

  // Ordenar clusters em ordem crescente (1 ao N)
  const sortedClusters = [...clusterMap.entries()].sort((a, b) => a[0] - b[0]);

  // Guardar dados dos clusters para o modal
  window._clusterData = new Map();

  let html = '';
  sortedClusters.forEach(([clusterId, clusterCities]) => {
    const color = colors[clusterId % colors.length];
    const avgLat = (clusterCities.reduce((sum, c) => sum + (c.latitude || 0), 0) / clusterCities.length).toFixed(2);
    const avgLon = (clusterCities.reduce((sum, c) => sum + (c.longitude || 0), 0) / clusterCities.length).toFixed(2);
    const avgPop = formatPopulation(clusterCities.reduce((sum, c) => sum + (c.population || 0), 0) / clusterCities.length);
    const preview = clusterCities.slice(0, 5);

    window._clusterData.set(clusterId, clusterCities);

    html += `
      <div class="cluster-card" style="border-left-color: ${color}">
        <h3>Cluster ${clusterId + 1} (${clusterCities.length} cidades)</h3>
        <div class="centroid-info">
          Centróide: Lat ${avgLat}, Lon ${avgLon}, Pop média: ${avgPop}
        </div>
        <div class="cluster-cities">
          ${preview.map(c => `<span>${c.name}</span>`).join('')}
          ${clusterCities.length > 5 ? `<span class="more-count">... +${clusterCities.length - 5} cidades</span>` : ''}
        </div>
        <button class="btn-ver-mais" data-cluster-id="${clusterId}" style="border-left-color: ${color}">
           Ver todas as ${clusterCities.length} cidades
        </button>
      </div>
    `;
  });

  container.innerHTML = html;

  // Event listeners para botões "Ver mais"
  container.querySelectorAll('.btn-ver-mais').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const cId = parseInt(e.target.dataset.clusterId);
      openClusterModal(cId, colors[cId % colors.length]);
    });
  });
};

/**
 * Abre o modal com todas as cidades de um cluster
 */
const openClusterModal = (clusterId, color) => {
  const clusterCities = window._clusterData.get(clusterId);
  if (!clusterCities) return;

  const overlay = document.getElementById('modal-overlay');
  const title = document.getElementById('modal-title');
  const body = document.getElementById('modal-body');

  title.textContent = `Cluster ${clusterId + 1} \u2014 ${clusterCities.length} cidades`;
  title.style.borderLeftColor = color;

  body.innerHTML = clusterCities
    .map(c => `<div class="modal-city-item">
      <strong>${c.name}</strong>
      <span>${c.country || ''} | Pop: ${formatPopulation(c.population)} | Lat: ${(c.latitude || 0).toFixed(2)}, Lon: ${(c.longitude || 0).toFixed(2)}</span>
    </div>`)
    .join('');

  overlay.style.display = 'flex';
  document.body.style.overflow = 'hidden';
};

const closeClusterModal = () => {
  document.getElementById('modal-overlay').style.display = 'none';
  document.body.style.overflow = '';
};

// ==================== INICIALIZAÇÃO ====================

const init = () => {
  // Event listeners para paginação
  document.getElementById('btn-fetch-cities').addEventListener('click', fetchFirstPage);
  document.getElementById('btn-search').addEventListener('click', search);
  document.getElementById('btn-prev').addEventListener('click', prevPage);
  document.getElementById('btn-next').addEventListener('click', nextPage);
  document.getElementById('btn-clear-selected').addEventListener('click', clearSelection);
  
  // Botões da seção K-means
  document.getElementById('btn-iniciar').addEventListener('click', iniciarDownload);
  document.getElementById('btn-salvar').addEventListener('click', salvarParaJson);
  document.getElementById('btn-carregar').addEventListener('click', carregarDeJson);
  document.getElementById('file-input-json').addEventListener('change', handleFileLoad);
  document.getElementById('btn-lixo').addEventListener('click', limparMemoria);
  document.getElementById('btn-run-kmeans').addEventListener('click', runKmeans);

  // Modal
  document.getElementById('modal-close').addEventListener('click', closeClusterModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeClusterModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeClusterModal();
  });

  // Delegação de eventos para botões de cidade
  document.getElementById('cities-list').addEventListener('click', handleCityAction);
  document.getElementById('selected-list').addEventListener('click', handleCityAction);

  // Enter no campo de busca
  document.getElementById('search-name').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') search();
  });

  // Restaurar cidades selecionadas do localStorage
  const savedCities = loadFromLocalStorage();
  appState.set('selectedCities', savedCities);

  // Atualizar status da memória
  updateMemoryStatus();

  // NÃO carregar cidades automaticamente - usuário deve clicar no botão
  renderSelectedCities();
};

document.addEventListener('DOMContentLoaded', init);