# 🌍 API Geo - Cidades e Agrupamento K-means

API REST para consulta de cidades com algoritmo K-means paralelizado para agrupamento geográfico.

## 📋 Sobre o Projeto

Projeto acadêmico que implementa:

- **API REST** própria para servir dados de ~10.000 cidades
- **Frontend** com interface de dois painéis (resultados + repositório de seleção)
- **Web Workers** para carregamento paralelo e processamento assíncrono
- **Algoritmo K-means** implementado do zero, paralelizado com Web Workers
- **Paradigma Funcional** - funções puras, imutabilidade, composição

## 🚀 Tecnologias

| Camada | Tecnologia |
|--------|------------|
| Backend | Node.js + Express |
| Frontend | HTML5 + CSS3 + JavaScript Vanilla |
| Paralelismo | Web Workers |
| Dados | JSON (~10.000 cidades) |

## 📦 Instalação

```bash
# Clonar repositório
git clone https://github.com/jonathasDavid/API-K-means.git
cd API-K-means

# Instalar dependências da API
cd api
npm install

# Iniciar API (porta 3000)
npm start

# Em outro terminal, iniciar o Frontend (porta 5500)
cd ../frontend
node server.js
```

## 🖥️ Acesso

| Serviço | URL |
|---------|-----|
| Frontend | http://localhost:5500 |
| API | http://localhost:3000 |

## 🔌 Endpoints da API

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/` | Informações da API |
| GET | `/geo/cities` | Lista cidades (paginado) |
| GET | `/geo/cities?namePrefix=São` | Busca por nome |
| GET | `/geo/cities?offset=0&limit=10` | Paginação |
| GET | `/geo/cities/:id` | Cidade por ID |
| GET | `/geo/metadata` | Informações do dataset |
| GET | `/health` | Status da API |

## 🧮 Algoritmo K-means

Implementação explícita do K-means com:

- **Inicialização K++** para melhor distribuição de centroides
- **Métricas:** Latitude, Longitude e População (normalizadas)
- **Paralelização** via Web Workers
- **Convergência** automática ou limite de iterações

### Fluxo do Algoritmo:

1. Inicializa K centroides usando K++ (distribuição proporcional à distância)
2. Atribui cada cidade ao centroide mais próximo (distância euclidiana)
3. Recalcula centroides como média do cluster
4. Repete até convergência ou limite de iterações

## 🌐 Acesso em Rede (Radmin VPN)

A API suporta acesso remoto via Radmin VPN:

```javascript
// Outros computadores podem acessar:
const API_URL = 'http://SEU_IP:3000';
```

## 📁 Estrutura do Projeto

```
API-K-means/
├── api/
│   ├── server.js          # Servidor Express
│   ├── package.json
│   └── utils/
│       └── dataUtils.js   # Funções puras (paradigma funcional)
├── frontend/
│   ├── index.html         # Interface principal
│   ├── styles.css         # Estilos
│   ├── app.js             # Lógica do frontend
│   ├── server.js          # Servidor de arquivos estáticos
│   └── workers/
│       ├── fetchWorker.js   # Carregamento paralelo
│       └── kmeansWorker.js  # K-means paralelizado
├── requisitos/
│   ├── requisitos.txt     # Requisitos do projeto
│   ├── trabalho.txt       # Descrição do trabalho
│   └── cidades/
│       └── cidades.json   # Dataset de cidades
├── PASSO_A_PASSO.md       # Guia de implementação
└── README.md
```

## 🎯 Funcionalidades

- ✅ Busca de cidades por nome
- ✅ Paginação de resultados
- ✅ Seleção de cidades para análise
- ✅ Carregamento paralelo com Web Workers
- ✅ Agrupamento K-means paralelizado
- ✅ Visualização dos clusters gerados

## 👥 Autores

- Desenvolvido como projeto acadêmico

## 📄 Licença

Este projeto é para fins educacionais.
