import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settingsView } from '../../js/views/settings.js';

const state = { settings: [], loaded: ['settings'], store: { kind: 'server' }, settingsInfo: null };
const view = (extra = {}) => settingsView({ ...state, ...extra });
const control = (html, key) => html.match(new RegExp(`<(?:input|select)[^>]*data-setting="${key}"[^>]*>`))?.[0];

test('proactive defaults on, note sharing off, each job has a model preference', () => {
  const html = view();
  for (const k of ['morning', 'evening', 'weekly']) assert.match(control(html, k), /checked/);
  assert.doesNotMatch(control(html, 'notesOptIn'), /checked/);
  for (const k of ['intake', 'plan', 'roadmap', 'coach', 'brief']) assert.match(control(html, k), /<select/);
  const saved = view({ settings: [{ id: 'privacy', notesOptIn: true }, { id: 'proactive', morning: false }, { id: 'models', coach: 'qwen-nothink' }] });
  assert.match(control(saved, 'notesOptIn'), /checked/);
  assert.doesNotMatch(control(saved, 'morning'), /checked/);
  assert.match(saved, /data-setting="coach"[^>]*>[\s\S]*?value="qwen-nothink" selected/);
});

test('saving and one-way doors stay disabled until server settings load, and while busy', () => {
  for (const extra of [{ loaded: [] }, { store: { kind: 'local' } }, { settingsBusy: true }]) {
    const html = view(extra);
    assert.match(control(html, 'notesOptIn'), /disabled/);
    assert.match(html, /type="submit"[^>]*disabled/);
  }
  assert.doesNotMatch(control(view(), 'notesOptIn'), /disabled/);
  assert.match(view(), /data-wipe="data"/);
  assert.match(view(), /name="confirm"[^>]*required[^>]*pattern="DELETE"/);
  assert.match(view(), /data-wipe="traces"/);
  assert.match(view(), /name="confirm"[^>]*required[^>]*pattern="DELETE TRACES"/);
});

test('status shows key presence, stored rates and trace size while escaping remote text', () => {
  const html = view({ settingsInfo: { models: [{ id: '<bad>', keyEnv: 'EXAMPLE_KEY', keyPresent: true }, { id: 'qwen', keyPresent: false }], traceBytes: 2048,
    prices: { currency: 'CNY', unit: 'per 1M tokens', version: '2026-12-15', models: { '<bad>': { checked: '2026-12-15', bands: { standard: { input: 2, inputCached: 1, output: 8 } }, sources: ['javascript:alert(1)'] } } } } });
  assert.match(html, /Key detected/);
  assert.match(html, /Key missing/);
  assert.match(html, /2\.0 KB/);
  assert.match(html, /2026-12-15/);
  assert.match(html, /&lt;bad&gt;/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.match(view(), /Loading key status/);
  assert.match(view({ settingsInfo: { error: '<offline>' } }), /&lt;offline&gt;/);
});
