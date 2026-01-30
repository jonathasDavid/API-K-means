/**
 * K-means Worker - Algoritmo de agrupamento paralelizado
 * Implementação explícita do K-means com validações e métricas
 */

// ===================================================================
// Validações
// ===================================================================

/**
 * Valida os parâmetros de entrada do K-means
 * @throws {Error} Se os parâmetros forem inválidos
 */
const validateInput = (cities, k) => {
  if (!cities || cities.length === 0) {
    throw new Error('Nenhuma cidade fornecida para clusterização');
  }
  
  if (k < 2) {
    throw new Error('O número de clusters (K) deve ser pelo menos 2');
  }
  
  if (k > cities.length) {
    throw new Error(`Número de clusters (${k}) maior que cidades disponíveis (${cities.length})`);
  }
};

// ===================================================================
// Funções de Distância
// ===================================================================

/**
 * Calcula distância euclidiana entre cidade e centróide
 * Usando dados normalizados
 */
const euclideanDistance = (city, centroid) => {
  return Math.sqrt(
    Math.pow(city.normalizedLat - centroid.lat, 2) +
    Math.pow(city.normalizedLon - centroid.lon, 2) +
    Math.pow(city.normalizedPop - centroid.pop, 2)
  );
};

/**
 * Inicializa centroides aleatoriamente usando K++ (melhor distribuição)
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
      const minDist = Math.min(...centroids.map(c => euclideanDistance(city, c)));
      return minDist * minDist; // Quadrado da distância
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
 * Atribui cada cidade ao centróide mais próximo
 */
const assignClusters = (cities, centroids) => {
  return cities.map(city => {
    let minDist = Infinity;
    let closestCluster = 0;
    
    centroids.forEach((centroid, index) => {
      const dist = euclideanDistance(city, centroid);
      if (dist < minDist) {
        minDist = dist;
        closestCluster = index;
      }
    });
    
    return closestCluster;
  });
};

/**
 * Recalcula centroides baseado nas atribuições
 * @param {Array} oldCentroids - Centroides anteriores (para manter órfãos)
 */
const updateCentroids = (cities, assignments, k, oldCentroids = []) => {
  const newCentroids = [];
  
  for (let i = 0; i < k; i++) {
    const clusterCities = cities.filter((_, index) => assignments[index] === i);
    
    if (clusterCities.length > 0) {
      newCentroids.push({
        lat: clusterCities.reduce((sum, c) => sum + c.normalizedLat, 0) / clusterCities.length,
        lon: clusterCities.reduce((sum, c) => sum + c.normalizedLon, 0) / clusterCities.length,
        pop: clusterCities.reduce((sum, c) => sum + c.normalizedPop, 0) / clusterCities.length
      });
    } else {
      // Cluster vazio - tentar manter centroid antigo, senão reinicializar
      if (oldCentroids[i]) {
        newCentroids.push(oldCentroids[i]);
      } else {
        const randomCity = cities[Math.floor(Math.random() * cities.length)];
        newCentroids.push({
          lat: randomCity.normalizedLat,
          lon: randomCity.normalizedLon,
          pop: randomCity.normalizedPop
        });
      }
    }
  }
  
  return newCentroids;
};

/**
 * Verifica se os centroides convergiram
 */
const hasConverged = (oldCentroids, newCentroids, threshold = 0.0001) => {
  for (let i = 0; i < oldCentroids.length; i++) {
    const dist = Math.sqrt(
      Math.pow(oldCentroids[i].lat - newCentroids[i].lat, 2) +
      Math.pow(oldCentroids[i].lon - newCentroids[i].lon, 2) +
      Math.pow(oldCentroids[i].pop - newCentroids[i].pop, 2)
    );
    if (dist > threshold) return false;
  }
  return true;
};

// ===================================================================
// Métricas de Qualidade
// ===================================================================

/**
 * Calcula inertia (Within-Cluster Sum of Squares)
 * Menor é melhor - indica compactação dos clusters
 * @param {Array} cities - Cidades com atribuições
 * @param {Array} assignments - Atribuições de cluster
 * @param {Array} centroids - Centroides finais
 * @returns {number} Inertia total
 */
const calculateInertia = (cities, assignments, centroids) => {
  return cities.reduce((total, city, index) => {
    const centroid = centroids[assignments[index]];
    const dist = euclideanDistance(city, centroid);
    return total + (dist * dist);
  }, 0);
};

/**
 * Calcula coesão média de cada cluster
 * @param {Array} cities - Cidades
 * @param {Array} assignments - Atribuições
 * @param {Array} centroids - Centroides
 * @param {number} k - Número de clusters
 * @returns {Array} Coesão de cada cluster
 */
const calculateClusterCohesion = (cities, assignments, centroids, k) => {
  const cohesions = [];
  
  for (let i = 0; i < k; i++) {
    const clusterCities = cities.filter((_, index) => assignments[index] === i);
    
    if (clusterCities.length === 0) {
      cohesions.push(0);
    } else {
      const avgDist = clusterCities.reduce((sum, city) => {
        return sum + euclideanDistance(city, centroids[i]);
      }, 0) / clusterCities.length;
      cohesions.push(avgDist);
    }
  }
  
  return cohesions;
};

/**
 * Conta cidades por cluster
 * @param {Array} assignments - Atribuições
 * @param {number} k - Número de clusters
 * @returns {Array} Contagem por cluster
 */
const countByCluster = (assignments, k) => {
  const counts = new Array(k).fill(0);
  assignments.forEach(cluster => counts[cluster]++);
  return counts;
};

// ===================================================================
// Algoritmo Principal
// ===================================================================

/**
 * Executa algoritmo K-means completo
 */
const kmeans = (cities, k, maxIterations) => {
  // Validar entrada
  validateInput(cities, k);
  
  let centroids = initializeCentroids(cities, k);
  let assignments = [];
  let iteration = 0;
  
  while (iteration < maxIterations) {
    // Atribuir clusters
    assignments = assignClusters(cities, centroids);
    
    // Calcular novos centroides (passando os antigos para tratamento de órfãos)
    const newCentroids = updateCentroids(cities, assignments, k, centroids);
    
    // Reportar progresso
    self.postMessage({
      type: 'iteration',
      iteration: iteration + 1
    });
    
    // Verificar convergência
    if (hasConverged(centroids, newCentroids)) {
      centroids = newCentroids;
      break;
    }
    
    centroids = newCentroids;
    iteration++;
  }
  
  // Calcular métricas de qualidade
  const inertia = calculateInertia(cities, assignments, centroids);
  const cohesion = calculateClusterCohesion(cities, assignments, centroids, k);
  const clusterSizes = countByCluster(assignments, k);
  
  return { 
    assignments, 
    iterations: iteration + 1,
    converged: iteration < maxIterations,
    metrics: {
      inertia,
      cohesion,
      clusterSizes
    }
  };
};

// Handler de mensagens
self.onmessage = (e) => {
  const { cities, k, maxIterations } = e.data;
  
  try {
    const result = kmeans(cities, k, maxIterations);
    
    self.postMessage({
      type: 'complete',
      clusters: result.assignments,
      iterations: result.iterations,
      converged: result.converged,
      metrics: result.metrics
    });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error.message  
    });
  }
};
