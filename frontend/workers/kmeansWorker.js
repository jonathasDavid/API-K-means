/**
 * K-means Worker - Cálculo paralelo de distâncias
 * Cada worker é responsável por calcular distâncias para UM centróide
 * Isso permite ter K workers para K clusters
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
 * Calcula distâncias de todas as cidades para um centróide específico
 */
const calculateDistancesToCentroid = (cities, centroid) => {
  return cities.map(city => euclideanDistance(city, centroid));
};

/**
 * Handler de mensagens
 */
self.onmessage = (e) => {
  const { type, cities, centroid, clusterId } = e.data;
  
  try {
    if (type === 'calculateDistances') {
      // Modo: calcular distâncias de todas as cidades para um centróide
      const distances = calculateDistancesToCentroid(cities, centroid);
      
      self.postMessage({
        type: 'distances',
        clusterId,
        distances
      });
    } else {
      // Modo legado (se necessário)
      self.postMessage({
        type: 'error',
        message: 'Tipo de operação não reconhecido'
      });
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error.message  
    });
  }
};
