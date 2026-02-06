# 🌍 API Geo - Cidades e Agrupamento K-means

Consumo da API GeoDB Cities (RapidAPI) com algoritmo K-means paralelizado para agrupamento geográfico.

## 📋 Sobre o Projeto

Projeto acadêmico que implementa:

- **Consumo da API GeoDB Cities** via RapidAPI (REST, paginação offset/limit)
- **Servidor proxy** Node.js/Express para evitar CORS e inserir chave da API
- **Frontend** com interface de dois painéis (resultados + seleção de cidades)
- **4 Web Workers paralelos** para carregamento em lote (10 em 10) com fila centralizada
- **Processamento assíncrono** com protocolo de comunicação Worker ↔ Main Thread
- **Algoritmo K-means** implementado do zero, paralelizado com K Web Workers
- **Paradigma Funcional** — funções puras, imutabilidade, composição

## 🚀 Tecnologias

| Camada | Tecnologia |
|--------|------------|
| API Externa | GeoDB Cities (RapidAPI) |
| Backend (Proxy) | Node.js + Express |
| Frontend | HTML5 + CSS3 + JavaScript Vanilla |
| Paralelismo | Web Workers |
| Dados | ~738.000 cidades disponíveis via API |

## 📦 Instalação

```bash
# Clonar repositório
git clone https://github.com/jonathasDavid/API-K-means.git
cd API-K-means

# Instalar dependências da API (proxy)
cd api
npm install

# Iniciar servidor proxy (porta 3000)
npm start

# Em outro terminal, iniciar o Frontend (porta 5500)
cd ../frontend
node server.js
```

## 🖥️ Acesso

| Serviço | URL |
|---------|-----|
| Frontend | http://localhost:5500 |
| Servidor Proxy | http://localhost:3000 |

## 🔌 Endpoints do Servidor

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/` | Informações da API |
| GET | `/geo/cities` | Lista cidades do dataset local (paginado) |
| GET | `/geo/cities/:id` | Cidade por ID (dataset local) |
| GET | `/geo/metadata` | Informações do dataset local |
| GET | `/geodb/cities-proxy` | **Proxy para GeoDB Cities (RapidAPI)** |
| GET | `/health` | Status do servidor |

### Proxy para GeoDB Cities

O endpoint `/geodb/cities-proxy` repassa as requisições para `https://wft-geo-db.p.rapidapi.com/v1/geo/cities` com a chave da API no header. Parâmetros aceitos:

```
GET /geodb/cities-proxy?limit=10&offset=0
GET /geodb/cities-proxy?limit=10&offset=0&namePrefix=São
```

## 🔧 Configuração da API Key

A chave da RapidAPI está configurada em [api/server.js](api/server.js). Para usar sua própria chave:

1. Crie uma conta em [rapidapi.com](https://rapidapi.com)
2. Inscreva-se no plano gratuito de [GeoDB Cities](https://rapidapi.com/wirefreethought/api/geodb-cities)
3. Substitua a chave no arquivo `api/server.js`:

```javascript
'x-rapidapi-key': 'SUA_CHAVE_AQUI'
```

## 🔄 Web Workers Paralelos (Fetch)

A obtenção de dados é realizada de forma **paralela** com **4 Web Workers** simultâneos:

```
Main Thread (coordenador)
├── Worker 0: offsets [0, 40, 80, 120, ...]
├── Worker 1: offsets [10, 50, 90, 130, ...]
├── Worker 2: offsets [20, 60, 100, 140, ...]
└── Worker 3: offsets [30, 70, 110, 150, ...]
```

### Protocolo de Comunicação

| Direção | Mensagem | Descrição |
|---------|----------|-----------|
| Worker → Main | `requestFetch` | Worker solicita permissão para buscar |
| Main → Worker | `fetchApproved` | Main libera (1 por vez, respeitando rate limit) |
| Worker → Main | `pageResult` | Resultado de uma página de 10 cidades |
| Worker → Main | `workerComplete` | Worker finalizou todos os seus offsets |
| Main → Worker | `stop` | Abortar (alvo de 10.000 atingido) |

Os offsets são distribuídos de forma **intercalada** entre os Workers. Uma **fila centralizada** no Main Thread garante que apenas 1 requisição por vez seja enviada à API (respeitando o rate limit de ~1 req/seg).

## 🧮 Algoritmo K-means

Implementação explícita do K-means com:

- **Inicialização K++** para melhor distribuição de centroides
- **Métricas:** Latitude, Longitude e População (normalizadas)
- **Paralelização** via K Web Workers (1 por cluster)
- **Convergência** automática ou limite de iterações

### Fluxo do Algoritmo:

1. Inicializa K centroides usando K++ (distribuição proporcional à distância)
2. Atribui cada cidade ao centroide mais próximo (distância euclidiana)
3. Recalcula centroides como média do cluster
4. Repete até convergência ou limite de iterações

## 🎮 Fluxo de Uso

### Painel de Resultados (API GeoDB)
1. Clique em **"Buscar Cidades"** para carregar as primeiras 10 cidades
2. Use a **paginação** para navegar entre páginas
3. **Filtre** por nome usando o campo de busca
4. **Selecione** cidades para o painel de seleção

### Seção K-means
| Botão | Ação |
|-------|------|
| **Iniciar** | Baixa cidades da API (10 em 10) usando **4 Workers paralelos** e guarda na memória |
| **Salvar** | Exporta os dados da memória para um arquivo `.json` |
| **Carregar** | Importa um arquivo `.json` para a memória (sem precisar da API) |
| **Lixo** | Limpa os dados da memória |
| **Executar K-means** | Roda o algoritmo com K workers paralelos |

> **Nota:** O plano gratuito da RapidAPI permite ~1 req/seg. Os 4 Workers compartilham uma fila centralizada que respeita esse rate limit (1.1s entre requisições). Para baixar 10.000 cidades de 10 em 10, leva ~18 min. Use **Salvar/Carregar** para evitar re-download.

## 📁 Estrutura do Projeto

```
API-K-means/
├── api/
│   ├── server.js          # Servidor Express + proxy RapidAPI
│   ├── package.json
│   └── utils/
│       └── dataUtils.js   # Funções puras (paradigma funcional)
├── frontend/
│   ├── index.html         # Interface principal
│   ├── styles.css         # Estilos (modal, clusters, etc.)
│   ├── app.js             # Lógica do frontend (REST + offset)
│   ├── server.js          # Servidor de arquivos estáticos
│   └── workers/
│       ├── fetchWorker.js   # Worker paralelo (4 instâncias) com protocolo de fila
│       └── kmeansWorker.js  # K-means paralelizado (K instâncias)
├── requisitos/
│   ├── requisitos.txt     # Requisitos do projeto
│   ├── trabalho.txt       # Descrição do trabalho
│   └── cidades/
│       └── cidades.json   # Dataset local de cidades
├── PASSO_A_PASSO.md       # Guia de implementação
└── README.md
```

## 🎯 Funcionalidades

- ✅ Consumo da API GeoDB Cities (RapidAPI) via proxy
- ✅ Busca de cidades por nome (paginação offset/limit)
- ✅ Seleção de cidades para análise
- ✅ Download em lote (10 em 10) com **4 Web Workers paralelos** e fila centralizada
- ✅ Salvar/Carregar dados em JSON (evitar re-download)
- ✅ Agrupamento K-means paralelizado com K workers
- ✅ Modal para visualização detalhada de clusters
- ✅ Limpeza de memória

## 👥 Autores

- Desenvolvido como projeto acadêmico

## 📄 Licença

Este projeto é para fins educacionais.
