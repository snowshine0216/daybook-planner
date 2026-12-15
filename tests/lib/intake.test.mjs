import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractUrls, buildIntakeMessages, parseIntake, INTAKE_VERSION } from '../../js/lib/intake.js';
import { TODAY, TEXT, URLS, GOOD } from './intake.fixtures.mjs';

const parse = (json) => parseIntake(json, { text: TEXT, today: TODAY });
const fields = (w) => w.map((x) => [x.index, x.field]);
const withP = (i, patch) => ({ pursuits: GOOD.pursuits.map((p, j) => (j === i ? { ...p, ...patch } : p)) });

test('extractUrls finds every URL verbatim, without trailing punctuation', () => {
  assert.deepEqual(extractUrls(TEXT), URLS);
  assert.deepEqual(extractUrls('see https://a.io/x。 and (https://b.io/y). https://en.wikipedia.org/wiki/Foo_(bar)'),
    ['https://a.io/x', 'https://b.io/y', 'https://en.wikipedia.org/wiki/Foo_(bar)']);
});

test('the prompt fixes today, keeps the text verbatim and asks for JSON with exact URLs', () => {
  const [sys, user] = buildIntakeMessages(TEXT, TODAY);
  assert.equal(sys.role, 'system');
  assert.match(sys.content, /JSON/);
  assert.match(sys.content, /never invent/i);
  assert.match(user.content, /2026-12-16 \(Wednesday\)/);
  assert.ok(user.content.includes(TEXT));
  assert.match(INTAKE_VERSION, /^intake@\d+$/);
});

test('good output → 3 drafts, URLs verbatim, prerequisite title mapped to a draft id, no warnings', () => {
  const { drafts, warnings } = parse(GOOD);
  assert.deepEqual(warnings, []);
  assert.deepEqual(drafts.map((d) => [d.draftId, d.kind, d.effortHours, d.deadline, d.resources]), [
    ['d1', 'book', 6, '2026-12-25', [URLS[0]]], ['d2', 'video', 4, '2026-12-21', [URLS[1]]], ['d3', 'course', 5, '2026-12-31', [URLS[2]]]]);
  assert.deepEqual(drafts[2].prerequisites, ['d2']);
  assert.equal(drafts[0].assumptions, '~20 pages/hour');
});

test('an invented or altered URL is dropped; the real URL is attached to the best-matching draft', () => {
  const { drafts, warnings } = parse(withP(2, { resources: ['https://backtrader.com/quickstart', 'https://made.up/x'] }));
  assert.deepEqual(drafts[2].resources, [URLS[2]]);
  assert.deepEqual(fields(warnings), [[2, 'resources'], [2, 'resources'], [2, 'resources']]);
  assert.match(warnings.at(-1).message, /attached/i);
});

test('a URL the model left out is attached by matching its line (CJK too)', () => {
  const { drafts } = parse(withP(2, { resources: [] }));
  assert.deepEqual(drafts[2].resources, [URLS[2]]);
  assert.deepEqual(drafts[0].resources, [URLS[0]]);
});

test('missing or past deadlines and missing effort are flagged for the user, not guessed', () => {
  const { drafts, warnings } = parse({ pursuits: [{ ...GOOD.pursuits[0], deadline: null }, { ...GOOD.pursuits[1], deadline: '2026-12-01' }, { ...GOOD.pursuits[2], effortHours: 'a lot' }] });
  assert.deepEqual([drafts[0].deadline, drafts[1].deadline], [null, null]);
  assert.deepEqual(fields(warnings), [[0, 'deadline'], [1, 'deadline'], [2, 'effortHours']]);
});

test('unknown prerequisites are dropped with a warning; entries without a title are dropped', () => {
  const { drafts, warnings } = parse({ pursuits: [{ ...GOOD.pursuits[0], prerequisites: ['Ghost course'] }, { title: '  ' }] });
  assert.equal(drafts.length, 1);
  assert.deepEqual(drafts[0].prerequisites, []);
  assert.deepEqual(fields(warnings), [[0, 'prerequisites'], [1, 'title'], [null, 'resources'], [null, 'resources']], 'links with no matching row stay unattached (T4 grade S6)');
});

test('output that is not {pursuits: [...]} gives no drafts and one shape warning', () => {
  [null, 'x', {}, { pursuits: 'no' }].forEach((json) => assert.deepEqual(fields(parse(json).warnings), [[null, 'shape']]));
});

test('reviewOutcome records what the user changed, per field, for error analysis', async () => {
  const { reviewOutcome } = await import('../../js/lib/intake.js');
  const { drafts } = parse(GOOD);
  const saved = [{ ...drafts[0], effortHours: 9 }, { ...drafts[2], deadline: '2026-12-30', title: 'backtrader quickstart' }, { ...drafts[0], draftId: 'd9', title: 'New' }];
  assert.deepEqual(reviewOutcome(drafts, saved), { proposed: 3, saved: 3, dropped: 1, added: 1, edited: 2, fields: { effortHours: 1, title: 1, deadline: 1 } });
  assert.deepEqual(reviewOutcome(drafts, drafts), { proposed: 3, saved: 3, dropped: 0, added: 0, edited: 0, fields: {} });
});

test('a link used on more rows than it appears in the text is kept on the best-matching row only (T4 grade S5)', () => {
  const { drafts, warnings } = parse(withP(1, { resources: [URLS[1], URLS[0]] }));
  assert.deepEqual(drafts.map((d) => d.resources), [[URLS[0]], [URLS[1]], [URLS[2]]]);
  assert.deepEqual(fields(warnings), [[1, 'resources']]);
});

test('effort that cannot fit before the deadline, or that was clamped, is flagged (T4 grade S2)', () => {
  const { warnings } = parse({ pursuits: [{ ...GOOD.pursuits[0], effortHours: 56, deadline: '2026-12-17' }, { ...GOOD.pursuits[1], effortHours: 5000 }, GOOD.pursuits[2]] });
  assert.deepEqual(fields(warnings), [[0, 'effortHours'], [1, 'effortHours'], [1, 'effortHours']]);
  assert.match(warnings[0].message, /56h by 2026-12-17/);
});

test('a deadline with a time part is read as its date (T4 grade N5); prerequisite cycles and duplicate titles are flagged (N6)', () => {
  const p = GOOD.pursuits;
  const { drafts, warnings } = parse({ pursuits: [{ ...p[0], deadline: '2026-12-25T00:00:00Z', prerequisites: [p[1].title] }, { ...p[1], prerequisites: [p[0].title] }, { ...p[2], title: p[1].title, prerequisites: [] }] });
  assert.equal(drafts[0].deadline, '2026-12-25');
  assert.deepEqual(drafts.map((d) => d.prerequisites), [['d2'], [], []]);
  assert.deepEqual(fields(warnings), [[1, 'prerequisites'], [2, 'title']]);
});

test('reviewOutcome ignores edits that normalize away, like trailing spaces (T4 grade N7)', async () => {
  const { reviewOutcome } = await import('../../js/lib/intake.js');
  const { drafts } = parse(GOOD);
  assert.equal(reviewOutcome(drafts, drafts.map((d) => ({ ...d, title: `${d.title}  ` }))).edited, 0);
});
