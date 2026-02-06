/**
 * API REST - Servidor de Cidades
 * Compatível com o modelo GeoDB Cities API
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { processData } = require('./utils/dataUtils');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Carregar dados das cidades (uma única vez na inicialização)
let cities = [];
const dataPath = path.join(__dirname, '..', 'requisitos', 'cidades', 'cidades.json');

try {
  const rawData = fs.readFileSync(dataPath, 'utf8');
  cities = JSON.parse(rawData);
  console.log(`✅ Dataset carregado: ${cities.length} cidades`);
} catch (error) {
  console.error('❌ Erro ao carregar dataset:', error.message);
  process.exit(1);
}

/**
 * GET /
 * Página inicial da API
 */
app.get('/', (req, res) => {
  res.json({
    name: 'API de Cidades',
    version: '1.0.0',
    endpoints: {
      cities: 'GET /geo/cities',
      cityById: 'GET /geo/cities/:id',
      metadata: 'GET /geo/metadata',
      health: 'GET /health'
    },
    examples: [
      '/geo/cities?offset=0&limit=10',
      '/geo/cities?sort=population&order=desc',
      '/geo/cities?country=Brazil&limit=50'
    ]
  });
});

/**
 * GET /geo/cities
 * Endpoint principal compatível com GeoDB
 * 
 * Query Parameters:
 * - offset: índice inicial (padrão: 0)
 * - limit: quantidade por página (padrão: 10)
 * - sort: campo para ordenação (name, country, population, latitude, longitude)
 * - order: direção da ordenação (asc, desc)
 * - country: filtrar por país
 * - namePrefix: filtrar por prefixo do nome
 */
app.get('/geo/cities', (req, res) => {
  try {
    const result = processData(cities, req.query);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /geo/cities/:id
 * Buscar cidade por ID
 */
app.get('/geo/cities/:id', (req, res) => {
  const city = cities.find(c => c.id === req.params.id);
  
  if (!city) {
    return res.status(404).json({ error: 'Cidade não encontrada' });
  }
  
  res.json({ data: city });
});

/**
 * GET /geo/metadata
 * Retorna informações sobre o dataset
 */
app.get('/geo/metadata', (req, res) => {
  const countries = [...new Set(cities.map(c => c.country))];
  
  res.json({
    totalCities: cities.length,
    totalCountries: countries.length,
    countries: countries.sort()
  });
});

/**
 * GET /health
 * Health check do servidor
 */
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    cities: cities.length,
    timestamp: new Date().toISOString()
  });
});

/**
 * GET /geodb/cities-proxy
 * Proxy REST para a API GeoDB Cities no RapidAPI (evita CORS)
 */
app.get('/geodb/cities-proxy', async (req, res) => {
  try {
    const queryParams = new URLSearchParams(req.query).toString();
    const url = `https://wft-geo-db.p.rapidapi.com/v1/geo/cities${queryParams ? '?' + queryParams : ''}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'x-rapidapi-host': 'wft-geo-db.p.rapidapi.com',
        'x-rapidapi-key': '6ab81bdc59mshabcb18ea7008cb4p150893jsnfffaefd645c0'
      }
    });
    
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Erro no proxy GeoDB RapidAPI:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Caminho para o arquivo JSON de cidades da GeoDB
const geodbCitiesPath = path.join(__dirname, 'geodb_cities.json');

/**
 * GET /geodb/cities/status
 * Verifica se o arquivo JSON de cidades existe
 */
app.get('/geodb/cities/status', (req, res) => {
  try {
    if (fs.existsSync(geodbCitiesPath)) {
      const stats = fs.statSync(geodbCitiesPath);
      const data = JSON.parse(fs.readFileSync(geodbCitiesPath, 'utf8'));
      res.json({
        exists: true,
        count: data.length,
        size: `${(stats.size / 1024 / 1024).toFixed(2)} MB`,
        lastModified: stats.mtime
      });
    } else {
      res.json({ exists: false, count: 0 });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /geodb/cities
 * Retorna todas as cidades salvas do JSON
 */
app.get('/geodb/cities', (req, res) => {
  try {
    if (!fs.existsSync(geodbCitiesPath)) {
      return res.status(404).json({ 
        error: 'Arquivo de cidades não encontrado. Baixe as cidades da API primeiro.' 
      });
    }
    
    const data = JSON.parse(fs.readFileSync(geodbCitiesPath, 'utf8'));
    res.json({
      data: data,
      count: data.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /geodb/cities
 * Salva as cidades no arquivo JSON
 */
app.post('/geodb/cities', (req, res) => {
  try {
    const { cities } = req.body;
    
    if (!cities || !Array.isArray(cities)) {
      return res.status(400).json({ error: 'Dados inválidos. Envie um array de cidades.' });
    }
    
    fs.writeFileSync(geodbCitiesPath, JSON.stringify(cities, null, 2), 'utf8');
    
    console.log(`✅ ${cities.length} cidades salvas em geodb_cities.json`);
    
    res.json({
      success: true,
      count: cities.length,
      message: `${cities.length} cidades salvas com sucesso!`
    });
  } catch (error) {
    console.error('Erro ao salvar cidades:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Iniciar servidor (escuta em todas as interfaces para acesso em rede)
const HOST = '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`\n🚀 API de Cidades rodando em http://localhost:${PORT}`);
  console.log(`\n🌐 Para acesso em rede, use seu IP + porta ${PORT}`);
  console.log(`   Exemplo: http://SEU_IP:${PORT}/geo/cities`);
  console.log(`\n📍 Endpoints disponíveis:`);
  console.log(`   GET /geo/cities          - Listar cidades (paginado)`);
  console.log(`   GET /geo/cities/:id      - Buscar cidade por ID`);
  console.log(`   GET /geo/metadata        - Informações do dataset`);
  console.log(`   GET /health              - Status do servidor`);
  console.log(`\n📝 Exemplos de uso:`);
  console.log(`   http://localhost:${PORT}/geo/cities?offset=0&limit=10`);
  console.log(`   http://localhost:${PORT}/geo/cities?sort=population&order=desc`);
  console.log(`   http://localhost:${PORT}/geo/cities?country=Brazil&limit=50`);
});
