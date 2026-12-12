import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT ?? 5173);
const CATALOG_URL = process.env.CATALOG_URL ?? 'http://localhost:8081';
const SCHEDULING_URL = process.env.SCHEDULING_URL ?? 'http://localhost:8082';
const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');

const upstreams = [
  { prefix: '/api/catalog/', target: CATALOG_URL, health: '/actuator/health' },
  { prefix: '/api/scheduling/', target: SCHEDULING_URL, health: '/health' },
];

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const forwardedHeaders = ['content-type', 'content-length', 'accept'];

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function proxy(req, res, upstream) {
  const target = new URL('/api/' + req.url.slice(upstream.prefix.length), upstream.target);
  const headers = {};
  for (const name of forwardedHeaders) {
    if (req.headers[name]) {
      headers[name] = req.headers[name];
    }
  }
  const request = http.request(target, { method: req.method, headers, timeout: 15000 }, (response) => {
    const responseHeaders = { ...response.headers };
    delete responseHeaders['access-control-allow-origin'];
    delete responseHeaders.vary;
    res.writeHead(response.statusCode ?? 502, responseHeaders);
    response.pipe(res);
  });
  request.on('timeout', () => request.destroy(new Error('timeout')));
  request.on('error', () => {
    if (!res.headersSent) {
      sendJson(res, 503, {
        timestamp: new Date().toISOString(),
        status: 503,
        error: 'Service Unavailable',
        message: 'Servico indisponivel no momento. Verifique se as APIs estao em execucao.',
        path: req.url,
      });
    }
  });
  req.pipe(request);
}

async function checkHealth(upstream) {
  try {
    const response = await fetch(new URL(upstream.health, upstream.target), { signal: AbortSignal.timeout(2000) });
    return response.ok ? 'UP' : 'DOWN';
  } catch {
    return 'DOWN';
  }
}

async function health(res) {
  const [catalog, scheduling] = await Promise.all(upstreams.map(checkHealth));
  sendJson(res, 200, { gateway: 'UP', catalog, scheduling });
}

async function serveStatic(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const decoded = decodeURIComponent(pathname);
  const requested = path.normalize(path.join(PUBLIC_DIR, decoded));
  if (!requested.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end();
    return;
  }
  let filePath = requested;
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
  } catch {
    filePath = path.extname(requested) ? requested : path.join(PUBLIC_DIR, 'index.html');
  }
  try {
    const content = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(filePath)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Arquivo nao encontrado');
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/api/health') {
    health(res);
    return;
  }
  const upstream = upstreams.find((item) => req.url.startsWith(item.prefix));
  if (upstream) {
    proxy(req, res, upstream);
    return;
  }
  if (req.url.startsWith('/api/')) {
    sendJson(res, 404, { status: 404, error: 'Not Found', message: 'Rota nao encontrada', path: req.url });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`Orvalho web em http://localhost:${PORT}`);
  console.log(`Catalogo: ${CATALOG_URL} | Agenda: ${SCHEDULING_URL}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
