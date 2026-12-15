// Static file resolution (pure). Only the browser app is served: never data/, server code, tests or dotfiles.
import { normalize, join, extname, sep } from 'node:path';

const PUBLIC_TOP = new Set(['index.html', 'css', 'js', 'favicon.ico']);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

export const resolveStatic = (root, urlPath) => {
  const raw = decode(String(urlPath).split('?')[0]);
  if (raw === null) return null;
  const rel = normalize(raw === '/' ? '/index.html' : raw).replace(/^[/\\]+/, '');
  const top = rel.split(sep)[0];
  if (rel.startsWith('..') || !PUBLIC_TOP.has(top) || rel.split(sep).some((p) => p.startsWith('.'))) return null;
  return join(root, rel);
};

export const contentType = (path) => TYPES[extname(path)] ?? 'application/octet-stream';
