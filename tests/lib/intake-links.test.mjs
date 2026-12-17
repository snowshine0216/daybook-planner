// Intake links: honest copies, one row per link, leftovers only onto a row whose title really matches the link's line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { honestLinks, attachLeftovers } from '../../js/lib/intake-links.js';

const row = (title, resources = []) => ({ draftId: title, index: 0, title, resources });

test('a kept copy with trailing prose punctuation is stored trimmed, so the leftover pass does not add it twice (N-b)', () => {
  const text = 'see https://a.com/x.';
  const { kept } = honestLinks(['https://a.com/x.'], text);
  assert.deepEqual(kept, ['https://a.com/x']);
  const out = attachLeftovers([row('A', kept)], text);
  assert.deepEqual([out.drafts[0].resources, out.warnings], [['https://a.com/x'], []]);
});

test('a cut-off copy is dropped and the full link from the text is attached instead (NS1)', () => {
  const text = '1. 学卡尔曼滤波 https://zh.wikipedia.org/wiki/卡尔曼滤波';
  const { kept, dropped } = honestLinks(['https://zh.wikipedia.org/wiki/'], text);
  assert.deepEqual([kept, dropped], [[], ['https://zh.wikipedia.org/wiki/']]);
  assert.deepEqual(attachLeftovers([row('学卡尔曼滤波', kept)], text).drafts[0].resources, ['https://zh.wikipedia.org/wiki/卡尔曼滤波']);
});

test('one shared Han character is not a match: a stray link stays loose (S6)', () => {
  const text = '1. 看完 3Blue1Brown 线性代数 https://y.example/pl\n2. 读完《原则》 https://principles.example/';
  const out = attachLeftovers([row('看完线性代数')], text);
  assert.deepEqual(out.drafts[0].resources, ['https://y.example/pl']);
  assert.ok(out.warnings.some((w) => /principles\.example.*not on any row/.test(w.message)));
  const swim = attachLeftovers([row('学习跑步')], '学习游泳 https://pool.example/s');
  assert.deepEqual(swim.drafts[0].resources, []);
});
