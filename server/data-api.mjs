// /api/data routes (I/O). Bulk clear is a one-way door: it needs header x-daybook-confirm: DELETE.
import { routeData, docError } from './collections.mjs';
import { sendJson, readBody, parseJson } from './http.mjs';

const CONFIRM = 'DELETE';

const putDoc = async (req, res, store, { name, id }) => {
  const { value, error } = parseJson(await readBody(req));
  const problem = error ?? docError(value, id);
  if (problem) return sendJson(res, 400, { error: problem });
  await store.put(name, value);
  return sendJson(res, 200, { ok: true });
};

const clearAll = async (req, res, store, { name }) => {
  if (req.headers['x-daybook-confirm'] !== CONFIRM) return sendJson(res, 403, { error: `bulk delete needs header x-daybook-confirm: ${CONFIRM}` });
  await store.clear(name);
  return sendJson(res, 200, { ok: true });
};

const HANDLERS = {
  list: async (req, res, store, r) => sendJson(res, 200, await store.list(r.name)),
  put: putDoc,
  remove: async (req, res, store, r) => { await store.remove(r.name, r.id); return sendJson(res, 200, { ok: true }); },
  clear: clearAll,
};

export const handleData = (req, res, store) => {
  const route = routeData(req.method, req.url);
  if (!route) return sendJson(res, 404, { error: 'unknown data route' });
  return HANDLERS[route.op](req, res, store, route);
};
