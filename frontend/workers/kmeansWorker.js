/**
 * K-means Worker - Algoritmo de agrupamento paralelizado
 * Implementação explícita do K-means
 */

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
 */
const updateCentroids = (cities, assignments, k) => {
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
      // Cluster vazio - reinicializar com cidade aleatória
      const randomCity = cities[Math.floor(Math.random() * cities.length)];
      newCentroids.push({
        lat: randomCity.normalizedLat,
        lon: randomCity.normalizedLon,
        pop: randomCity.normalizedPop
      });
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

/**
 * Executa algoritmo K-means completo
 */
const kmeans = (cities, k, maxIterations) => {
  let centroids = initializeCentroids(cities, k);
  let assignments = [];
  let iteration = 0;
  
  while (iteration < maxIterations) {
    // Atribuir clusters
    assignments = assignClusters(cities, centroids);
    
    // Calcular novos centroides
    const newCentroids = updateCentroids(cities, assignments, k);
    
    // Reportar progresso
    self.postMessage({
      type: 'iteration',
      iteration: iteration + 1
    });
    
    // Verificar convergência
    if (hasConverged(centroids, newCentroids)) {
      break;
    }
    
    centroids = newCentroids;
    iteration++;
  }
  
  return { assignments, iterations: iteration + 1 };
};

// Handler de mensagens
self.onmessage = (e) => {
  const { cities, k, maxIterations } = e.data;
  
  try {
    const result = kmeans(cities, k, maxIterations);
    
    self.postMessage({
      type: 'complete',
      clusters: result.assignments,
      iterations: result.iterations
    });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error.message
    });
  }
};
