// J14 (T9): arrange a week (replayed LLM call) → Traces tab: call count and total cost equal a script summing
// data/traces/*.jsonl → open a call (waterfall, messages, cost lines) → add a failure label → it is on disk and counted →
// promote → the case file has the input and no gold → filtered JSONL export round-trips.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { api, seed, arrangeOnce } from './plan-helpers.mjs';
import { foldTraces } from '../../js/lib/traces.js';

const DATA = process.env.DAYBOOK_DATA_DIR;
const fromDisk = () => {
  const dir = join(DATA, 'traces');
  return foldTraces(readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))));
};
const yuan = (n) => `¥${n.toFixed(4)}`;
const LABEL = 'j14-wrong-day';

const totals = async (page, { shot, check }) => {
  await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: 'Traces' }).click();
  await expect(page.locator('[data-kpi="calls"]')).toBeVisible();
  await shot('traces', { fullPage: true });
  const disk = fromDisk();
  const ui = { calls: await page.locator('[data-kpi="calls"]').textContent(), cost: await page.locator('[data-kpi="cost-total"]').textContent() };
  const script = { calls: String(disk.length), cost: yuan(disk.reduce((a, t) => a + (Number(t.cost?.amount) || 0), 0)) };
  check('the Traces tab shows the same call count and total cost as a script summing data/traces/*.jsonl', ui.calls === script.calls && ui.cost === script.cost, { ui, script });
  check('every call row is listed', (await page.locator('#trace-list tbody tr').count()) === disk.length);
};

const openAndLabel = async (page, { shot, check }) => {
  const row = page.locator('#trace-list tbody tr', { hasText: 'schedule.propose' }).first();
  const id = await row.getAttribute('data-id');
  await row.click();
  await expect(page.locator('#trace-detail')).toBeVisible();
  check('the detail shows the pipeline waterfall, the messages and the cost lines', (await page.locator('#trace-detail .wf-row').count()) >= 1
    && (await page.locator('#trace-detail pre.msg').count()) >= 1 && (await page.locator('#trace-cost-lines tbody tr').count()) === 3);
  await page.locator('#trace-label-input').fill(LABEL);
  await page.getByRole('button', { name: 'Add label' }).click();
  await expect(page.locator('#trace-detail .t-label', { hasText: LABEL })).toBeVisible();
  await shot('labelled', { fullPage: true });
  await expect.poll(() => fromDisk().find((t) => t.id === id)?.labels).toEqual([LABEL]);
  check('the label is on disk in the trace file', true, id);
  check('the label is counted by job × model', (await page.locator('#trace-labels tbody tr', { hasText: LABEL }).count()) === 1);
  return id;
};

const promote = async (page, { check }, id) => {
  await page.getByRole('button', { name: 'Promote to eval case' }).click();
  await expect(page.locator('#toast')).toContainText('Promoted to an eval case');
  const dir = join(DATA, 'cases');
  const file = readdirSync(dir).find((f) => f.includes(id));
  const c = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  check('the promoted case holds the call\'s input and no gold answer', c.source.traceId === id && c.input.messages.length >= 2 && !('gold' in c) && !('expected' in c), Object.keys(c));
};

const exportJsonl = async (page, { check }, id) => {
  await page.locator('[data-trace-filter="label"]').selectOption(LABEL);
  await expect(page.locator('[data-kpi="calls"]')).toHaveText('1');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#trace-export').click()]);
  const lines = readFileSync(await file.path(), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const server = (await api(page, 'GET', '/api/traces')).filter((t) => t.id === id);
  check('the label filter narrows the list, and its JSONL export round-trips to the same trace', lines.length === 1 && JSON.stringify(lines) === JSON.stringify(server), file.suggestedFilename());
};

test('J14 traces: totals = script, label on disk, promote without gold, JSONL export', async ({ page, evidence }) => {
  test.setTimeout(240_000);
  await seed(page);
  await arrangeOnce(page);
  await totals(page, evidence);
  const id = await openAndLabel(page, evidence);
  await promote(page, evidence, id);
  await exportJsonl(page, evidence, id);
});
