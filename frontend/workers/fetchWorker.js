/**
 * Fetch Worker - Carregamento paralelo de cidades
 * Cada worker é responsável por buscar um subconjunto de páginas
 */

self.onmessage = async (e) => {
  const { pages, baseUrl, limit } = e.data;
  const allCities = [];
  
  try {
    for (const pageIndex of pages) {
      const offset = pageIndex * limit;
      const url = `${baseUrl}/geo/cities?offset=${offset}&limit=${limit}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Erro na requisição: ${response.status}`);
      }
      
      const result = await response.json();
      
      if (result.data && result.data.length > 0) {
        allCities.push(...result.data);
        
        // Enviar progresso para o main thread
        self.postMessage({
          type: 'progress',
          count: result.data.length,
          page: pageIndex
        });
      }
    }
    
    // Enviar resultado final
    self.postMessage({
      type: 'complete',
      cities: allCities
    });
    
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error.message
    });
  }
};
