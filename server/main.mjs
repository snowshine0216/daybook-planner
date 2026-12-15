// Daybook local server (I/O shell). Binds to 127.0.0.1 only. Data API (T1); the LLM gateway arrives in T2.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { resolveStatic, contentType } from './static.mjs';
import { createFsStore } from './store-fs.mjs';
import { handleData } from './data-api.mjs';
import { send, sendJson, requestAllowed } from './http.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const localDay = () => new Date().toLocaleDateString('sv-SE');

const serveStatic = async (req, res) => {
  const file = resolveStatic(ROOT, req.url);
  const body = file ? await readFile(file).catch(() => null) : null;
  return body ? send(res, 200, body, contentType(file)) : send(res, 404, 'not found');
};

const router = (store, port) => (req, res) => {
  if (!requestAllowed(req.headers, port())) return sendJson(res, 403, { error: 'host not allowed' });
  const path = req.url.split('?')[0];
  if (path === '/api/health') return sendJson(res, 200, { ok: true, store: 'server' });
  if (path.startsWith('/api/data/')) return handleData(req, res, store);
  if (path.startsWith('/api/')) return sendJson(res, 404, { error: 'unknown api route' });
  return serveStatic(req, res);
};

export const startServer = ({ port = 4317, dataDir = join(ROOT, 'data'), today = localDay } = {}) => new Promise((resolve) => {
  const box = {};
  const route = router(createFsStore({ dir: dataDir, today }), () => box.server.address().port);
  const server = createServer((req, res) => Promise.resolve(route(req, res)).catch((e) => sendJson(res, 500, { error: e.message })));
  box.server = server;
  server.listen(port, '127.0.0.1', () => resolve(server));
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const dataDir = process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data');
  startServer({ port: Number(process.env.DAYBOOK_PORT ?? 4317), dataDir })
    .then((s) => console.log(`Daybook on http://127.0.0.1:${s.address().port} (data: ${dataDir})`));
}
