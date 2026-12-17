// Browser I/O for the Traces screen (T9): the server's trace routes. Each returns null / false when the server is not there.
const enc = encodeURIComponent;
const json = (r) => (r.ok ? r.json() : null);
const send = (url, method, body) => fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const tracesApi = {
  list: () => fetch('/api/traces').then(json).catch(() => null),
  spans: (traceId) => fetch(`/api/traces/${enc(traceId)}/spans`).then(json).catch(() => null),
  setLabels: (id, labels) => send(`/api/traces/${enc(id)}/labels`, 'PUT', { labels }).then((r) => r.ok).catch(() => false),
  promote: (id) => send(`/api/traces/${enc(id)}/promote`, 'POST', {}).then(json).catch(() => null),
};
