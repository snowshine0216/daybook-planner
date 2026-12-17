// /api/plan routes (I/O, T8). Replace is a one-way door: header x-daybook-confirm: REPLACE, and a snapshot is taken first.
// A merge is ordinary writes through /api/data; the browser asks for a snapshot before it starts.
import { replaceError } from './collections.mjs';
import { sendJson, readBody, parseJson } from './http.mjs';

const CONFIRM = 'REPLACE';

/** @param {any} req @param {any} res @param {any} store */
const replace = async (req, res, store) => {
  if (req.headers['x-daybook-confirm'] !== CONFIRM) return sendJson(res, 403, { error: `replace needs header x-daybook-confirm: ${CONFIRM}` });
  const { value, error } = parseJson(await readBody(req));
  const problem = error ?? replaceError(value);
  if (problem) return sendJson(res, 400, { error: problem });
  return sendJson(res, 200, { ok: true, snapshot: await store.replaceAll(value.collections) });
};

/** @type {Record<string, (req: any, res: any, store: any) => Promise<void>>} */
const ROUTES = {
  'POST /api/plan/replace': replace,
  'POST /api/plan/snapshot': async (req, res, store) => sendJson(res, 200, { ok: true, snapshot: await store.snapshot('merge') }),
};

/** @param {any} req @param {any} res @param {any} store */
export const handlePlan = (req, res, store) => {
  const route = ROUTES[`${req.method} ${req.url.split('?')[0]}`];
  return route ? route(req, res, store) : sendJson(res, 404, { error: 'unknown plan route' });
};
