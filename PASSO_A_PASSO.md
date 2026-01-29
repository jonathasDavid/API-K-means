# Passo a Passo - API de Cidades e Agrupamento K-means Paralelizado

Este documento descreve o passo a passo para implementação do projeto de API de Cidades com agrupamento K-means paralelizado.

---

## 📋 Visão Geral do Projeto

O projeto consiste em criar uma aplicação que integra:
- Uma **API REST própria** (substitui a GeoDB Cities API) para fornecimento de dados geográficos
- Uma **aplicação frontend** com interface de dois painéis (resultados + seleção)
- **Consumo assíncrono** com paginação e ordenação
- **Carregamento paralelo** de ~10.000 cidades usando Web Workers
- Um **algoritmo K-means paralelizado** com memória compartilhada

### Por que criar API própria?
A GeoDB Cities API possui limites de requisição que dificultam experimentos com alto grau de paralelismo. A API própria permite testes intensivos sem limitações de rate limiting.

---

## 🚀 Etapas de Implementação

### Etapa 1: Configuração do Ambiente

1. Criar a estrutura de pastas do projeto:
   ```
   apiGeo/
   ├── api/                    # Backend da API REST
   ├── frontend/               # Aplicação cliente
   │   └── workers/            # Web Workers
   └── requisitos/
       └── cidades/
           └── cidades.json    # Dataset (já disponível)
   ```

2. Inicializar o projeto Node.js para a API:
   - Executar `npm init`
   - Instalar dependências: `express`, `cors`

3. Configurar o ambiente de desenvolvimento do frontend

---

### Etapa 2: Dataset de Cidades (✅ Já Disponível)

O arquivo `requisitos/cidades/cidades.json` já contém ~10.000 cidades com a estrutura:

```json
{
  "id": "3917610",
  "wikiDataId": "Q1049",
  "name": "Sudan",
  "country": "Sudan",
  "latitude": 15,
  "longitude": 32,
  "population": 48945000
}
```

**Campos disponíveis:**
- `id` - Identificador único
- `wikiDataId` - ID do WikiData
- `name` - Nome da cidade
- `country` - País
- `latitude` - Latitude (métrica para K-means)
- `longitude` - Longitude (métrica para K-means)
- `population` - População (métrica para K-means)

---

### Etapa 3: Desenvolvimento da API REST

**Objetivo:** Criar API compatível com o endpoint `GET /geo/cities` da GeoDB.

1. **Configurar o servidor Express:**
   ```javascript
   // Arquivo: api/server.js
   // - Importar express e cors
   // - Carregar dados de requisitos/cidades/cidades.json
   // - Configurar porta (ex: 3000)
   ```

2. **Implementar endpoint `GET /geo/cities`:**
   - **Paginação:**
     - `offset` - índice inicial (padrão: 0)
     - `limit` - quantidade por página (padrão: 10)
   - **Ordenação:**
     - `sort` - campo para ordenar (ex: `name`, `population`)
     - `order` - direção (`asc` ou `desc`)
   - **Filtros básicos:**
     - `countryId` ou `country` - filtrar por país
     - `namePrefix` - buscar por prefixo do nome

3. **Formato de resposta (compatível GeoDB):**
   ```json
   {
     "data": [...],
     "metadata": {
       "currentOffset": 0,
       "totalCount": 10000
     }
   }
   ```

4. **Testar a API:**
   - `GET http://localhost:3000/geo/cities?offset=0&limit=10`
   - `GET http://localhost:3000/geo/cities?sort=population&order=desc`

---

### Etapa 4: Implementação do Paradigma Funcional

**Obrigatório:** Todo o sistema deve adotar programação funcional.

1. **Criar funções puras para manipulação de dados:**
   ```javascript
   // Funções sem efeitos colaterais
   const filterByCountry = (cities, country) => cities.filter(c => c.country === country);
   const sortByField = (cities, field, order) => [...cities].sort(...);
   const paginate = (cities, offset, limit) => cities.slice(offset, offset + limit);
   ```

2. **Garantir imutabilidade:**
   - Usar `map`, `filter`, `reduce` em vez de loops mutáveis
   - Retornar novos objetos/arrays (não modificar originais)
   - Usar spread operator (`...`) para cópias

3. **Compor funções (pipeline):**
   ```javascript
   const processData = pipe(
     filterByCountry,
     sortByField,
     paginate
   );
   ```

---

### Etapa 5: Interface Gráfica com Dois Painéis

**Requisito:** Interface com dois espaços distintos.

1. **Painel 1 - Resultados da API:**
   - Exibir cidades retornadas pela API (paginadas)
   - Botões de navegação entre páginas
   - Cada cidade com botão "Selecionar"

2. **Painel 2 - Repositório de Seleção:**
   - Lista de cidades escolhidas pelo usuário
   - Armazenamento temporário para análise posterior
   - Botão para remover cidades selecionadas

3. **Consumo assíncrono:**
   - Usar `fetch` com `async/await`
   - Não bloquear interface durante requisições
   - Indicadores de carregamento (loading)
   - Preservar estado durante navegação

4. **Estrutura HTML sugerida:**
   ```html
   <div class="container">
     <div class="panel" id="results">
       <!-- Cidades da API -->
     </div>
     <div class="panel" id="selected">
       <!-- Cidades selecionadas -->
     </div>
   </div>
   <button id="loadAll">Carregar Todas (~10.000)</button>
   ```

---

### Etapa 6: Carregamento Paralelo com Web Workers

**Requisito:** Carregar ~10.000 cidades de forma paralela.

1. **Criar Web Worker para fetch (`fetchWorker.js`):**
   ```javascript
   // Recebe: lista de páginas para buscar
   // Retorna: cidades obtidas
   self.onmessage = async (e) => {
     const { pages, baseUrl, limit } = e.data;
     const results = [];
     for (const page of pages) {
       const response = await fetch(`${baseUrl}?offset=${page * limit}&limit=${limit}`);
       const data = await response.json();
       results.push(...data.data);
     }
     self.postMessage(results);
   };
   ```

2. **Distribuir páginas entre workers:**
   - Calcular total de páginas: `totalPages = totalCities / limit`
   - **Não buscar em sequência** (dados ordenados por país)
   - Dividir páginas de forma intercalada ou aleatória entre workers
   - Exemplo: Worker 1 → páginas [0, 4, 8...], Worker 2 → páginas [1, 5, 9...]

3. **Instanciar múltiplos workers:**
   ```javascript
   const NUM_WORKERS = 4;
   const workers = [];
   for (let i = 0; i < NUM_WORKERS; i++) {
     workers.push(new Worker('workers/fetchWorker.js'));
   }
   ```

4. **Coletar resultados no main thread:**
   ```javascript
   let completedWorkers = 0;
   const allCities = [];
   
   workers.forEach(worker => {
     worker.onmessage = (e) => {
       allCities.push(...e.data);
       completedWorkers++;
       if (completedWorkers === NUM_WORKERS) {
         // Todos workers finalizaram - iniciar K-means
       }
     };
   });
   ```

---

### Etapa 7: Memória Compartilhada e Controle de Concorrência

**Requisito:** Usar memória compartilhada com algoritmo divisão e conquista.

1. **Criar SharedArrayBuffer para dados:**
   ```javascript
   // Estrutura: [lat, lon, pop, lat, lon, pop, ...]
   const FIELDS_PER_CITY = 3;
   const buffer = new SharedArrayBuffer(
     Float64Array.BYTES_PER_ELEMENT * totalCities * FIELDS_PER_CITY
   );
   const sharedData = new Float64Array(buffer);
   ```

2. **Princípios de concorrência:**
   - ✅ Múltiplas leituras simultâneas permitidas
   - ⚠️ Escrita controlada apenas no processo principal
   - Workers processam parcelas independentes

3. **Divisão e conquista:**
   - Dividir cidades entre workers
   - Cada worker processa seu subconjunto
   - Consolidar resultados no main thread

4. **Transferir buffer para workers:**
   ```javascript
   worker.postMessage({
     buffer: buffer,
     startIndex: workerStartIndex,
     endIndex: workerEndIndex
   });
   ```

---

### Etapa 8: Algoritmo K-means Paralelizado

**Requisito:** Implementação explícita e paralelizada (não usar bibliotecas).

1. **Entrada do usuário:**
   - Campo input para definir valor de K (número de clusters)
   - Botão para iniciar agrupamento

2. **Métricas de similaridade:**
   - `latitude` (normalizar para mesma escala)
   - `longitude` (normalizar para mesma escala)
   - `population` (normalizar para mesma escala)

3. **Estrutura do algoritmo K-means:**
   ```
   1. Inicializar K centroides aleatoriamente
   2. REPETIR até convergência:
      a. [PARALELO] Atribuir cada cidade ao centroide mais próximo
      b. [MAIN] Recalcular centroides (média de cada cluster)
      c. Verificar se centroides mudaram
   3. Retornar clusters finais
   ```

4. **Criar Worker para cálculo de distâncias (`kmeansWorker.js`):**
   ```javascript
   self.onmessage = (e) => {
     const { cities, centroids, startIdx, endIdx } = e.data;
     const assignments = [];
     
     for (let i = startIdx; i < endIdx; i++) {
       const city = cities[i];
       let minDist = Infinity;
       let closestCentroid = 0;
       
       centroids.forEach((centroid, idx) => {
         const dist = euclideanDistance(city, centroid);
         if (dist < minDist) {
           minDist = dist;
           closestCentroid = idx;
         }
       });
       
       assignments.push({ cityIndex: i, cluster: closestCentroid });
     }
     
     self.postMessage(assignments);
   };
   ```

5. **Função de distância euclidiana:**
   ```javascript
   const euclideanDistance = (city, centroid) => {
     return Math.sqrt(
       Math.pow(city.latitude - centroid.latitude, 2) +
       Math.pow(city.longitude - centroid.longitude, 2) +
       Math.pow(city.population - centroid.population, 2)
     );
   };
   ```

6. **Atualização de centroides (main thread):**
   ```javascript
   const updateCentroids = (cities, assignments, k) => {
     const clusters = Array.from({ length: k }, () => []);
     
     assignments.forEach(({ cityIndex, cluster }) => {
       clusters[cluster].push(cities[cityIndex]);
     });
     
     return clusters.map(cluster => ({
       latitude: average(cluster.map(c => c.latitude)),
       longitude: average(cluster.map(c => c.longitude)),
       population: average(cluster.map(c => c.population))
     }));
   };
   ```

7. **Critério de parada:**
   - Número máximo de iterações (ex: 100)
   - Ou quando centroides não mudam significativamente (threshold)

---

### Etapa 9: Visualização dos Resultados

1. **Exibir clusters gerados:**
   - Lista de clusters com suas cidades
   - Total de cidades em cada cluster
   - Informações do centroide de cada cluster

2. **Formato de apresentação sugerido:**
   ```
   Cluster 1 (2.340 cidades):
   - Centroide: lat=45.2, lon=-73.5, pop=500.000
   - Cidades: Toronto, Montreal, Ottawa...
   
   Cluster 2 (1.890 cidades):
   - Centroide: lat=-23.5, lon=-46.6, pop=1.200.000
   - Cidades: São Paulo, Rio de Janeiro...
   ```

3. **Opcional - Visualização gráfica:**
   - Mapa com cidades coloridas por cluster
   - Gráfico de dispersão (latitude x longitude)
   - Usar biblioteca como Leaflet ou Chart.js

---

### Etapa 10: Testes e Validação

1. **Testar API:**
   - Validar paginação
   - Validar filtros e ordenação
   - Testar com volumes grandes de dados

2. **Testar Web Workers:**
   - Verificar comunicação entre threads
   - Validar integridade dos dados transferidos

3. **Validar K-means:**
   - Verificar convergência do algoritmo
   - Comparar resultados com implementações conhecidas

---

## 📁 Estrutura Final do Projeto

```
apiGeo/
├── api/
│   ├── server.js              # Servidor Express
│   ├── package.json
│   └── utils/
│       └── dataUtils.js       # Funções puras (filtro, ordenação, paginação)
├── frontend/
│   ├── index.html             # Interface com dois painéis
│   ├── styles.css
│   ├── app.js                 # Lógica principal
│   └── workers/
│       ├── fetchWorker.js     # Worker para carregar cidades
│       └── kmeansWorker.js    # Worker para cálculo K-means
├── requisitos/
│   ├── requisitos.txt
│   ├── trabalho.txt
│   └── cidades/
│       └── cidades.json       # Dataset (~10.000 cidades)
├── PASSO_A_PASSO.md
└── README.md
```

---

## ⚙️ Tecnologias Utilizadas

| Componente | Tecnologia |
|------------|------------|
| API Backend | Node.js + Express |
| Dataset | JSON (`requisitos/cidades/cidades.json`) |
| Frontend | HTML/CSS/JavaScript Vanilla |
| Paralelismo | Web Workers |
| Memória Compartilhada | SharedArrayBuffer |
| Algoritmo | K-means (implementação própria) |

---

## 📌 Checklist de Requisitos

- [ ] **Programação Funcional:** Funções puras, imutabilidade, composição
- [ ] **API REST:** Endpoint `GET /geo/cities` com paginação e ordenação
- [ ] **Interface Dois Painéis:** Resultados da API + Repositório de seleção
- [ ] **Consumo Assíncrono:** Fetch sem bloqueio, interface responsiva
- [ ] **Web Workers - Fetch:** Carregamento paralelo de ~10.000 cidades
- [ ] **Distribuição Não Sequencial:** Páginas divididas de forma intercalada
- [ ] **Memória Compartilhada:** SharedArrayBuffer para dados
- [ ] **Divisão e Conquista:** Workers processam parcelas independentes
- [ ] **K-means Explícito:** Implementação própria (sem bibliotecas)
- [ ] **K-means Paralelizado:** Cálculo de distâncias em Web Workers
- [ ] **Valor K pelo Usuário:** Input para definir número de clusters
- [ ] **Métricas:** latitude, longitude, população (normalizadas)
- [ ] **Exibição de Clusters:** Mostrar cidades agrupadas ao final

---

## ⚠️ Pontos de Atenção

1. **Normalização de dados:** Population tem escala muito diferente de lat/lon
2. **CORS:** Configurar corretamente na API para permitir requisições do frontend
3. **Convergência K-means:** Definir critério de parada claro
4. **Performance:** Testar com diferentes números de workers
5. **SharedArrayBuffer:** Requer headers COOP/COEP no servidor
