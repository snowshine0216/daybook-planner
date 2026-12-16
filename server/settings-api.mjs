// Settings diagnostics and the two typed-confirmation deletion routes.
import { sendJson } from './http.mjs';
import { keyStatus } from './providers.mjs';

const destroy = async (req, res, ctx, kind) => {
  const token = kind === 'data' ? 'DELETE' : 'DELETE TRACES';
  if (req.headers['x-daybook-confirm'] !== token) return sendJson(res, 403, { error: `type ${token} to confirm` });
  if (kind === 'data') return sendJson(res, 200, { ok: true, snapshot: await ctx.store.clearAll() });
  await ctx.traces.clear();
  return sendJson(res, 200, { ok: true });
};

export const handleSettings = async (req, res, ctx) => {
  const path = req.url.split('?')[0];
  if (path === '/api/settings/status' && req.method === 'GET') {
    return sendJson(res, 200, { models: keyStatus(ctx.registry, ctx.configuredEnv), prices: ctx.prices, traceBytes: await ctx.traces.bytes() });
  }
  if (req.method === 'DELETE' && ['/api/settings/data', '/api/settings/traces'].includes(path)) return destroy(req, res, ctx, path.split('/').at(-1));
  return sendJson(res, 404, { error: 'unknown settings route' });
};
