const http = require('http');
const target = { hostname: '127.0.0.1', port: 3001 };
http.createServer((req, res) => {
  const upstream = http.request({ ...target, path: req.url, method: req.method, headers: { ...req.headers, host: 'localhost:3001' } }, response => {
    res.writeHead(response.statusCode || 502, response.headers);
    response.pipe(res);
  });
  upstream.setTimeout(10000, () => upstream.destroy(new Error('Upstream timed out')));
  upstream.on('error', () => { if (!res.headersSent) res.writeHead(503); res.end('aha-words is starting'); });
  req.pipe(upstream);
}).listen(80, '127.0.0.1');
