// Replay mode: recorded provider answers, real gateway, real traces (used by journeys; no network, no keys).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replayFetch, loadReplay } from '../../server/replay.mjs';
import { mkdirSync } from 'node:fs';
import { startServer } from '../../server/main.mjs';

const ENVELOPE = { choices: [{ message: { content: '{"pursuits":[]}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 3 } };
const ENTRIES = [{ match: 'makemore', body: ENVELOPE }];

test('replayFetch answers the first entry whose match is in the request body, else 404', async () => {
  const f = replayFetch(ENTRIES);
  const hit = await f('https://x/chat/completions', { method: 'POST', body: JSON.stringify({ messages: [{ content: 'watch makemore' }] }) });
  assert.equal(hit.status, 200);
  assert.deepEqual(await hit.json(), ENVELOPE);
  const miss = await f('https://x/chat/completions', { method: 'POST', body: '{"messages":[]}' });
  assert.equal(miss.status, 404);
});

test('DAYBOOK_LLM_REPLAY routes every call through the recording and still writes a trace', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-replay-'));
  const file = join(dir, 'replay.json');
  writeFileSync(file, JSON.stringify({ entries: ENTRIES }));
  const server = await startServer({ port: 0, dataDir: dir, llm: { env: { DAYBOOK_LLM_REPLAY: file } } });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const r = await (await fetch(`${base}/api/llm/intake.parse`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'deepseek-flash', messages: [{ role: 'user', content: 'makemore 1-2' }], json: true }) })).json();
    assert.equal(r.ok, true);
    assert.deepEqual(r.json, { pursuits: [] });
    const [t] = await (await fetch(`${base}/api/traces`)).json();
    assert.equal(t.job, 'intake.parse');
    assert.match(t.appVersion, /^replay:/);
  } finally { await new Promise((res) => server.close(res)); }
});

test('a replay folder merges every recording in name order', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'daybook-replay-dir-')), 'replay');
  mkdirSync(dir);
  writeFileSync(join(dir, 'b.json'), JSON.stringify({ entries: [{ match: 'b', body: {} }] }));
  writeFileSync(join(dir, 'a.json'), JSON.stringify({ entries: [{ match: 'a', body: {} }] }));
  writeFileSync(join(dir, 'a.source.mjs'), 'export {}');
  assert.deepEqual(loadReplay(dir).map((e) => e.match), ['a', 'b']);
});
