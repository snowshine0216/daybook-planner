// Browser LLM client (I/O). Every call goes to the local gateway, which talks to providers and writes the trace.
const JSON_HEADERS = { 'content-type': 'application/json' };

const readReply = async (res) => {
  const body = await res.json().catch(() => null);
  return body ?? { ok: false, status: 'http_error', error: `HTTP ${res.status}` };
};

export const createLlmClient = (fetchFn = (...a) => fetch(...a)) => {
  const send = (method, url, body) => fetchFn(url, { method, headers: JSON_HEADERS, body: JSON.stringify(body) });
  const bestEffort = (p) => p.then((res) => res.ok, () => false);
  return {
    call: (job, body) => send('POST', `/api/llm/${encodeURIComponent(job)}`, body)
      .then(readReply, () => ({ ok: false, status: 'network_error', error: 'The local server is not reachable.' })),
    status: () => fetchFn('/api/llm/status').then((r) => r.json()).catch(() => ({ models: [] })),
    outcome: (id, outcome) => bestEffort(send('PATCH', `/api/traces/${encodeURIComponent(id)}/outcome`, outcome)),
    span: (span) => bestEffort(send('POST', '/api/traces/spans', span)),
  };
};
