// Small HTTP helpers shared by the server routes (I/O).
const MAX_BODY = 5 * 1024 * 1024;

export const send = (res, status, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};

export const sendJson = (res, status, value) => send(res, status, JSON.stringify(value), 'application/json; charset=utf-8');

export const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', reject);
});

export const parseJson = (text) => { try { return { value: JSON.parse(text) }; } catch { return { error: 'invalid JSON' }; } };

// DNS-rebinding guard: only our own host names, and no cross-site Origin.
export const requestAllowed = ({ host, origin }, port) => {
  const own = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  return own.has(host) && (!origin || own.has(origin.replace(/^https?:\/\//, '')));
};
