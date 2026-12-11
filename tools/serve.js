// Servidor local mínimo SOLO para la vista previa del diseño (http://localhost:5178/tools/preview.html).
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ttf': 'font/ttf', '.png': 'image/png' };
http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(302, { Location: '/tools/preview.html' }); return res.end(); }
  const p = path.normalize(path.join(root, decodeURIComponent(req.url.split('?')[0])));
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (err, data) => {
    if (err) { res.writeHead(404); return res.end('no encontrado'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(5178, '127.0.0.1', () => console.log('Vista previa en http://localhost:5178/tools/preview.html'));
