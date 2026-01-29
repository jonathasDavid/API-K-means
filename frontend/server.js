/**
 * Servidor simples para servir arquivos estáticos do frontend
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 5500;
const HOST = '0.0.0.0'; // Aceita conexões de qualquer interface

const mimeTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(__dirname, filePath);

  const ext = path.extname(filePath);
  const contentType = mimeTypes[ext] || 'text/plain';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404);
        res.end('Arquivo não encontrado');
      } else {
        res.writeHead(500);
        res.end('Erro interno do servidor');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n🌐 Frontend rodando em http://localhost:${PORT}`);
  console.log(`\n📡 Para acesso em rede, use seu IP + porta ${PORT}`);
  console.log(`   Exemplo: http://SEU_IP:${PORT}`);
});
