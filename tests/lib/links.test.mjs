// T4 grade B1: links copied verbatim by the model are kept, whatever the script or form.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractLinks, isVerbatimLink, occurrences } from '../../js/lib/links.js';

test('a link copied exactly is verbatim: CJK paths, bare domains, parentheses, upper case', () => {
  const text = '读 https://zh.wikipedia.org/wiki/卡尔曼滤波 和 参考 dataintensive.net 和 github.com/karpathy/nanoGPT。(see https://x.com/a_(b)) HTTPS://A.COM/X';
  ['https://zh.wikipedia.org/wiki/卡尔曼滤波', 'dataintensive.net', 'github.com/karpathy/nanoGPT', 'https://x.com/a_(b)', 'HTTPS://A.COM/X']
    .forEach((l) => assert.ok(isVerbatimLink(text, l), l));
});

test('invented, altered, cut-off or non-link strings are not verbatim', () => {
  const text = 'see github.com/karpathy/nanoGPT and https://dataintensive.net/';
  ['https://made.up/x', 'https://github.com/karpathy/nanoGPT', 'github.com', 'github.com/karpathy', 'dataintensive', 'and', 'https://dataintensive.net']
    .forEach((l) => assert.equal(isVerbatimLink(text, l), false, l));
});

test('a link right before CJK text or a dash ends at the script change', () => {
  assert.ok(isVerbatimLink('https://a.com/xを読む', 'https://a.com/x'));
  assert.ok(isVerbatimLink('https://b.com/y—next', 'https://b.com/y'));
});

test('extractLinks finds scheme links (any script) and bare domains, trimmed of punctuation', () => {
  assert.deepEqual(extractLinks('读 https://zh.wikipedia.org/wiki/卡尔曼滤波 和 dataintensive.net、github.com/karpathy/nanoGPT. (https://b.io/y). Node.js e.g. ch.1-3'),
    ['https://zh.wikipedia.org/wiki/卡尔曼滤波', 'https://b.io/y', 'dataintensive.net', 'github.com/karpathy/nanoGPT']);
  assert.deepEqual(extractLinks('https://en.wikipedia.org/wiki/Foo_(bar) and https://b.com/y—next'), ['https://en.wikipedia.org/wiki/Foo_(bar)', 'https://b.com/y']);
});

test('occurrences counts how often a link appears in the text', () => {
  assert.equal(occurrences('a https://x.io/p b https://x.io/p', 'https://x.io/p'), 2);
  assert.equal(occurrences('a https://x.io/p', 'https://y.io'), 0);
});

test('a copy cut off before the rest of the link is refused (T4 re-grade NS1); a script change after a word is not a cut', () => {
  const text = '读 https://zh.wikipedia.org/wiki/卡尔曼滤波 and https://en.wikipedia.org/wiki/Kalman_filter_(disambiguation)';
  assert.equal(isVerbatimLink(text, 'https://zh.wikipedia.org/wiki/'), false);
  assert.equal(isVerbatimLink(text, 'https://en.wikipedia.org/wiki/Kalman_filter_'), false);
  assert.ok(isVerbatimLink(text, 'https://en.wikipedia.org/wiki/Kalman_filter_(disambiguation)'));
  assert.ok(isVerbatimLink('https://a.com/xを読む', 'https://a.com/x'));
});

test('angle brackets and quotes end a link (T4 re-grade N-b)', () => {
  assert.deepEqual(extractLinks('<https://a.com/x> and "https://b.com/y"'), ['https://a.com/x', 'https://b.com/y']);
});

test('a copy cut inside a CJK path segment is refused (T4 re-grade NS1′); a full CJK link is kept', () => {
  const text = '读 https://zh.wikipedia.org/wiki/卡尔曼滤波 吧';
  assert.equal(isVerbatimLink(text, 'https://zh.wikipedia.org/wiki/卡尔曼'), false);
  assert.ok(isVerbatimLink(text, 'https://zh.wikipedia.org/wiki/卡尔曼滤波'));
  assert.ok(isVerbatimLink('https://a.com/xを読む', 'https://a.com/x'));
});
