import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachRoomSignaling } from './signaling.mjs';
import { handleUsersApi } from './usersStore.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = resolve(__dirname, '..');
const distDir = join(rootDir, 'dist');
const port = Number(process.env.PORT) || 8787;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

let getStats = () => ({ rooms: 0, clients: 0 });

const server = createServer(async (req, res) => {
  const urlPath = new URL(req.url || '/', 'http://localhost').pathname;

  if (urlPath.startsWith('/api/users')) {
    const handled = await handleUsersApi(req, res);
    if (handled) return;
  }

  if (urlPath === '/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify({ ok: true, ...getStats() }));
    return;
  }

  if (!existsSync(distDir)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('FrontRow Live Room signaling server is running at /ws. Run "npm run build" to also serve the frontend.');
    return;
  }

  const mappedPath = urlPath === '/' ? '/index.html' : urlPath === '/landing' ? '/landing.html' : urlPath;
  const safePath = normalize(mappedPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(distDir, safePath);

  if (!filePath.startsWith(distDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    // Serve SPA fallback for client routes like /?room=FRONTROW-XXXX
    const fallback = join(distDir, 'index.html');
    if (!existsSync(fallback) || extname(safePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    filePath = fallback;
  }

  const ext = extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = filePath.includes(`${join('dist', 'assets')}`)
    ? 'public, max-age=31536000, immutable'
    : 'no-cache';

  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': cacheControl,
  });
  createReadStream(filePath).pipe(res);
});

const signaling = attachRoomSignaling(server, { path: '/ws' });
getStats = signaling.getStats;

server.listen(port, '0.0.0.0', () => {
  console.log(`[FrontRow Live Room] HTTP + WebSocket signaling listening on http://0.0.0.0:${port} (ws path: /ws)`);
});
