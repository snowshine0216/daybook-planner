// J13 (T8): export the plan and a progress report → empty the plan → import the file: the preview counts match the file →
// merge → export again equals the first file except exportedAt → importing again adds nothing → replace needs the typed
// word and leaves a snapshot → a .md roadmap goes to the roadmap box.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { api } from './plan-helpers.mjs';
import { chooseAcrossRepaint } from './j13-import-race.mjs';
import { STATE } from '../../tests/lib/plan-io.fixtures.mjs';

const PLAN = ['goals', 'milestones', 'pursuits', 'weekTargets', 'items'];
const clear = (page) => Promise.all(PLAN.map((c) => api(page, 'DELETE', `/api/data/${c}`, null, { 'x-daybook-confirm': 'DELETE' })));
const seed = async (page) => {
  await page.clock.setFixedTime(new Date('2026-12-16T10:00:00+08:00'));
  await page.goto('/');
  await clear(page);
  await Promise.all(PLAN.flatMap((c) => STATE[c].map((d) => api(page, 'PUT', `/api/data/${c}/${d.id}`, d))));
  await page.goto('/#goals');
  await page.reload();
};
const download = async (page, name) => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
};
const choose = (page, name, text, mimeType = 'application/json') => page.locator('#plan-import-file').setInputFiles({ name, mimeType, buffer: Buffer.from(text) });
const plural = (n, w) => `+${n} ${w}${n === 1 ? '' : 's'}`;
const expectedCounts = (f) => [plural(f.goals.length, 'goal'), plural(f.milestones.length, 'milestone'), plural(f.pursuits.length, 'pursuit'),
  plural(f.weekTargets.length, 'week target'), plural(f.blocks.length, 'block')].join(', ');

const exportBoth = async (page, { shot, check }) => {
  const json = await download(page, 'Export plan (JSON)');
  const report = await download(page, 'Progress report (.md)');
  const f = JSON.parse(json.text);
  await shot('plan-file-panel');
  check('the plan downloads as daybook-plan-<date>.json in daybook.plan/v1 with 1 goal, 2 milestones, 3 pursuits, 2 targets, 2 blocks',
    json.name === 'daybook-plan-2026-12-16.json' && f.schema === 'daybook.plan/v1' && expectedCounts(f) === '+1 goal, +2 milestones, +3 pursuits, +2 week targets, +2 blocks', json.name);
  check('the progress report downloads as Markdown with the goal, its pace and the burn-up table',
    report.name === 'daybook-progress-2026-12-16.md' && /## Ship a RAG demo — /.test(report.text) && /\| Month \| Planned \(cumulative\) \| Done \(cumulative\) \|/.test(report.text), report.text.slice(0, 300));
  return { text: json.text, file: f };
};

const importMerge = async (page, { shot, check }, first) => {
  await clear(page);
  await page.reload();
  await choose(page, 'my-plan.json', first.text);
  await expect(page.locator('#plan-import-preview')).toBeVisible();
  await shot('preview', { fullPage: true });
  const shown = await page.locator('#plan-import-preview p').first().textContent();
  check('the preview counts match the file', shown.includes(expectedCounts(first.file)), shown);
  await page.getByRole('button', { name: 'Merge into my plan' }).click();
  await expect(page.locator('#plan-import-preview')).toHaveCount(0);
  const items = await api(page, 'GET', '/api/data/items');
  check('after the merge the plan is on disk (2 linked blocks, 3 pursuits)', items.filter((i) => i.pursuitId).length === 2 && (await api(page, 'GET', '/api/data/pursuits')).length === 3);
  const again = await download(page, 'Export plan (JSON)');
  check('export → import into empty → export gives the same file except exportedAt', JSON.stringify({ ...JSON.parse(again.text), exportedAt: 0 }) === JSON.stringify({ ...first.file, exportedAt: 0 }));
};

const importAgain = async (page, { check }, first) => {
  await choose(page, 'my-plan.json', first.text);
  const shown = await page.locator('#plan-import-preview p').first().textContent();
  check('importing the same file again adds nothing (10 already here)', shown.includes('+0 goals, +0 milestones, +0 pursuits, +0 week targets, +0 blocks') && shown.includes('10 already here'), shown);
  await page.getByRole('button', { name: 'Cancel' }).click();
};

const openReplacement = async (page, first) => {
  await api(page, 'PUT', '/api/data/goals/goal-extra', { id: 'goal-extra', kind: 'outcome', title: 'Extra goal', startDate: '2026-12-16', targetDate: '2027-03-01', weeklyBudgetHours: 2 });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Extra goal' })).toBeVisible();
  await choose(page, 'my-plan.json', first.text);
  await expect(page.locator('#plan-import-preview')).toBeVisible();
  await page.locator('.pf-replace summary').click();
};

const replaceIt = async (page, { shot, check }, first) => {
  await openReplacement(page, first);
  await page.locator('#plan-replace-typed').fill('replace');
  await page.getByRole('button', { name: 'Replace my plan' }).click();
  await expect(page.locator('#toast')).toContainText('Type REPLACE');
  check('replace with the wrong word changes nothing', (await api(page, 'GET', '/api/data/goals')).some((g) => g.id === 'goal-extra'));
  await page.locator('#plan-replace-typed').fill('REPLACE');
  await page.getByRole('button', { name: 'Replace my plan' }).click();
  await expect(page.locator('#toast')).toContainText('snapshot replace-');
  await shot('replaced', { fullPage: true });
  const goals = await api(page, 'GET', '/api/data/goals');
  const snap = (await page.locator('#toast').textContent()).match(/snapshot (replace-\S+?)\./)?.[1];
  const kept = join(process.env.DAYBOOK_DATA_DIR, 'snapshots', snap ?? 'none', 'goals.json');
  check('REPLACE swaps the plan for the file\'s; the old plan (with the extra goal) is in the snapshot on disk',
    goals.map((g) => g.id).join() === 'goal-1' && existsSync(kept) && readFileSync(kept, 'utf8').includes('goal-extra'), { goals: goals.map((g) => g.id), snap });
};

const markdownRoadmap = async (page, { check }) => {
  await choose(page, 'roadmap.md', '## Goal: run 10 km by March (~3h/week)\n- Jan: 3 runs a week', 'text/markdown');
  await expect(page.locator('[data-roadmap-text]')).toHaveValue(/run 10 km by March/);
  check('a .md file goes into the roadmap box for the breakdown, not the JSON importer', (await page.locator('#plan-import-preview').count()) === 0);
};

const prerequisitePlan = () => ({ schema: 'daybook.plan/v1', goals: [], milestones: [], weekTargets: [], blocks: [],
  pursuits: [{ id: 'j13-a', title: 'Foundation', effortHours: 1, prerequisites: [] },
    { id: 'j13-b', title: 'Intermediate', effortHours: 1, prerequisites: ['j13-a'] },
    { id: 'j13-c', title: 'Advanced', effortHours: 1, prerequisites: ['j13-b'] }] });

const malformedPrerequisite = async (page, { check, shot }, plan) => {
  const bad = { ...plan, pursuits: plan.pursuits.map((p, i) => i === 2 ? { ...p, prerequisites: 'j13-b' } : p) };
  await chooseAcrossRepaint(page, { name: 'malformed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) });
  await expect(page.locator('#plan-import-preview')).toContainText('prerequisites must be a list of ids');
  check('malformed prerequisites show a named import error and no Merge action', await page.getByRole('button', { name: 'Merge into my plan' }).count() === 0);
  await shot('invalid-prerequisites', { fullPage: true });
  await page.getByRole('button', { name: 'Close', exact: true }).click();
};

const prerequisiteMerge = async (page, { check, shot }, plan) => {
  await choose(page, 'prerequisites.json', JSON.stringify(plan));
  await expect(page.locator('#plan-import-preview')).toContainText('+3 pursuits');
  await page.getByRole('button', { name: 'Merge into my plan' }).click();
  await expect(page.locator('#plan-import-preview')).toHaveCount(0);
  const rows = JSON.parse(readFileSync(join(process.env.DAYBOOK_DATA_DIR, 'pursuits.json'), 'utf8'));
  const [a, b, c] = ['Foundation', 'Intermediate', 'Advanced'].map((title) => rows.find((p) => p.title === title));
  check('merge keeps prerequisite-only copies and their full chain on disk', Boolean(a && b && c) && b.prerequisites.join() === a.id && c.prerequisites.join() === b.id
    && rows.find((p) => p.id === 'j13-a').title === 'Foundation renamed');
  await shot('prerequisites-merged', { fullPage: true });
};

const prerequisiteImport = async (page, evidence) => {
  await clear(page);
  const plan = prerequisitePlan();
  for (const p of plan.pursuits.slice(0, 2)) await api(page, 'PUT', `/api/data/pursuits/${p.id}`, { ...p, title: `${p.title} renamed` });
  await page.reload();
  await malformedPrerequisite(page, evidence, plan);
  await prerequisiteMerge(page, evidence, plan);
  await page.locator('[data-view="plan"]').click();
  const imported = page.locator('[data-pursuit="j13-c"]');
  await imported.getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('[data-form="pursuit-save"]')).toBeVisible();
  evidence.check('a pursuit without resource links opens in the Plan editor', await imported.isVisible());
};

test('J13 plan file: export → import → merge → round trip → replace', async ({ page, evidence }) => {
  test.setTimeout(180_000);
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
  await seed(page);
  const first = await exportBoth(page, evidence);
  await importMerge(page, evidence, first);
  await importAgain(page, evidence, first);
  await replaceIt(page, evidence, first);
  await markdownRoadmap(page, evidence);
  await prerequisiteImport(page, evidence);
});
