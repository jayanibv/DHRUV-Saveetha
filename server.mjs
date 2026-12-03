import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { pool } from './db.mjs';
import { api } from './api.mjs';

const publicFiles = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/styles.css', 'text/css; charset=utf-8'],
  ['/app.js', 'text/javascript; charset=utf-8'],
  ['/sw.js', 'text/javascript; charset=utf-8'],
  ['/manifest.webmanifest', 'application/manifest+json'],
  ['/icon.svg', 'image/svg+xml'],
  ['/vendor/qrcode.js', 'text/javascript; charset=utf-8'],
  ['/vendor/jsQR.js', 'text/javascript; charset=utf-8'],
  ['/vendor/jspdf.umd.min.js', 'text/javascript; charset=utf-8'],
  ['/vendor/jspdf.plugin.autotable.min.js', 'text/javascript; charset=utf-8'],
]);

export async function handleRequest(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  const path = req.url.split('?')[0];
  if (path.startsWith('/api/') && path !== '/api/health') {
    const protocol = process.env.VERCEL && req.headers['x-forwarded-proto'] === 'https' ? 'https:' : 'http:';
    return api(req, res, new URL(req.url, protocol + '//' + req.headers.host));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  if (path === '/api/health') {
    let database = 'unconfigured';
    if (pool) {
      try {
        await pool.query('SELECT 1');
        database = 'reachable';
      } catch {
        database = 'unavailable';
      }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ database }));
    return;
  }
  const file = path === '/' ? '/index.html' : path;
  const type = publicFiles.get(file);
  if (type) {
    try {
      const data = await readFile(new URL('.' + file, import.meta.url));
      res.writeHead(200, { 'Content-Type': type }).end(data);
      return;
    } catch {
      // Return the same response as for an unknown path.
    }
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
}

export default handleRequest;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.DHRUV_WEB_PORT || 4173);
  const host = process.env.HOST_BIND || '127.0.0.1';
  const server = createServer(handleRequest);
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
      ? `DHRUV web port ${port} is already in use. Set DHRUV_WEB_PORT to an available port and retry.`
      : `DHRUV could not start (${error.code || error.name}).`);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log(`DHRUV local server: http://localhost:${server.address().port}`);
  });
}
