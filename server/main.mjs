// Daybook local server (I/O shell). Binds to 127.0.0.1 only. T1 adds the data API, T2 the LLM gateway.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolveStatic, contentType } from './static.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const PORT = Number(process.env.DAYBOOK_PORT ?? 4317);

const send = (res, status, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};

const serveStatic = async (req, res) => {
  const file = resolveStatic(ROOT, req.url);
  if (!file) return send(res, 404, 'not found');
  const body = await readFile(file).catch(() => null);
  return body ? send(res, 200, body, contentType(file)) : send(res, 404, 'not found');
};

export const startServer = (port = PORT) => new Promise((resolve) => {
  const server = createServer((req, res) => serveStatic(req, res).catch(() => send(res, 500, 'server error')));
  server.listen(port, '127.0.0.1', () => resolve(server));
});

if (import.meta.url === `file://${process.argv[1]}`) {
  startServer().then((s) => console.log(`Daybook on http://127.0.0.1:${s.address().port}`));
}
