// Small HTTP helpers shared by the server routes (I/O).
const MAX_BODY = 5 * 1024 * 1024;

/** @param {any} res @param {number} status @param {string} body @param {string} [type] */
export const send = (res, status, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};

/** @param {any} res @param {number} status @param {unknown} value */
export const sendJson = (res, status, value) => send(res, status, JSON.stringify(value), 'application/json; charset=utf-8');

/** @param {any} req @returns {Promise<string>} */
export const readBody = (req) => new Promise((resolve, reject) => {
  /** @type {Buffer[]} */
  const chunks = [];
  let size = 0;
  req.on('data', (/** @type {Buffer} */ c) => { size += c.length; if (size > MAX_BODY) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', reject);
});

/** @param {string} text @returns {{ value?: any, error?: string }} */
export const parseJson = (text) => { try { return { value: JSON.parse(text) }; } catch { return { error: 'invalid JSON' }; } };

/** @param {{ host?: string, origin?: string }} headers @param {number} port @returns {boolean} */
export const requestAllowed = ({ host, origin }, port) => {
  const own = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  return Boolean(host && own.has(host) && (!origin || own.has(origin.replace(/^https?:\/\//, ''))));
};
