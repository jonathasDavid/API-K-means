/**
 * Utilitários de dados - Funções puras para manipulação de cidades
 * Seguindo o paradigma de programação funcional
 */

/**
 * Filtra cidades por país
 * @param {Array} cities - Lista de cidades
 * @param {string} country - Nome do país
 * @returns {Array} - Cidades filtradas
 */
const filterByCountry = (cities, country) => {
  if (!country) return cities;
  return cities.filter(city => 
    city.country.toLowerCase().includes(country.toLowerCase())
  );
};

/**
 * Filtra cidades por prefixo do nome
 * @param {Array} cities - Lista de cidades
 * @param {string} prefix - Prefixo do nome
 * @returns {Array} - Cidades filtradas
 */
const filterByNamePrefix = (cities, prefix) => {
  if (!prefix) return cities;
  return cities.filter(city => 
    city.name.toLowerCase().startsWith(prefix.toLowerCase())
  );
};

/**
 * Ordena cidades por um campo específico
 * @param {Array} cities - Lista de cidades
 * @param {string} field - Campo para ordenação
 * @param {string} order - Direção ('asc' ou 'desc')
 * @returns {Array} - Cidades ordenadas (nova array)
 */
const sortByField = (cities, field, order = 'asc') => {
  if (!field) return cities;
  
  const validFields = ['name', 'country', 'population', 'latitude', 'longitude'];
  if (!validFields.includes(field)) return cities;
  
  return [...cities].sort((a, b) => {
    let valueA = a[field];
    let valueB = b[field];
    
    // Comparação para strings
    if (typeof valueA === 'string') {
      valueA = valueA.toLowerCase();
      valueB = valueB.toLowerCase();
    }
    
    if (valueA < valueB) return order === 'asc' ? -1 : 1;
    if (valueA > valueB) return order === 'asc' ? 1 : -1;
    return 0;
  });
};

/**
 * Aplica paginação aos dados
 * @param {Array} cities - Lista de cidades
 * @param {number} offset - Índice inicial
 * @param {number} limit - Quantidade de itens
 * @returns {Array} - Cidades paginadas
 */
const paginate = (cities, offset = 0, limit = 10) => {
  return cities.slice(offset, offset + limit);
};

/**
 * Compõe múltiplas funções (pipeline)
 * @param  {...Function} fns - Funções para compor
 * @returns {Function} - Função composta
 */
const pipe = (...fns) => (initialValue) => 
  fns.reduce((value, fn) => fn(value), initialValue);

/**
 * Processa dados aplicando filtros, ordenação e paginação
 * @param {Array} cities - Lista de cidades
 * @param {Object} params - Parâmetros de processamento
 * @returns {Object} - Dados processados com metadata
 */
const processData = (cities, params) => {
  const {
    country,
    namePrefix,
    sort,
    order = 'asc',
    offset = 0,
    limit = 10
  } = params;

  // Aplicar filtros (imutável)
  let filtered = cities;
  filtered = filterByCountry(filtered, country);
  filtered = filterByNamePrefix(filtered, namePrefix);
  
  // Ordenar
  const sorted = sortByField(filtered, sort, order);
  
  // Paginar
  const paginated = paginate(sorted, parseInt(offset), parseInt(limit));
  
  return {
    data: paginated,
    metadata: {
      currentOffset: parseInt(offset),
      totalCount: sorted.length
    }
  };
};

module.exports = {
  filterByCountry,
  filterByNamePrefix,
  sortByField,
  paginate,
  pipe,
  processData
};
