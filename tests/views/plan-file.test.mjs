// Plan file panel (T8): export buttons, file input, preview counts / conflicts, merge, replace behind a typed word, errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFilePanel } from '../../js/views/plan-file.js';
import { exportPlan, diffImport } from '../../js/lib/plan-io.js';
import { STATE, EMPTY } from '../lib/plan-io.fixtures.mjs';

const plan = exportPlan(STATE, 'x');

test('closed: export JSON, progress report and a file input for .json / .md / .txt', () => {
  const html = planFilePanel(null);
  assert.match(html, /data-action="plan-export"/);
  assert.match(html, /data-action="plan-report"/);
  assert.match(html, /<input type="file" id="plan-import-file" accept="\.json,\.md,\.txt/);
});

test('preview: counts per kind, already-here count, conflicts by title, merge, typed replace, cancel', () => {
  const diff = diffImport(plan, { ...EMPTY, goals: [{ ...STATE.goals[0], id: 'goal-9' }] });
  const html = planFilePanel({ status: 'preview', fileName: 'p.json', plan, diff });
  assert.match(html, /p\.json/);
  assert.match(html, /\+1 goal, \+2 milestones, \+3 pursuits, \+2 week targets, \+2 blocks/);
  assert.match(html, /A second “Ship a RAG demo” \(goal\) will be added/);
  assert.match(html, /data-action="plan-merge"/);
  assert.match(html, /<input id="plan-replace-typed"[^>]*placeholder="Type REPLACE"/);
  assert.match(html, /data-action="plan-replace"/);
  assert.match(html, /data-action="plan-import-cancel"/);
});

test('errors are listed; while merging the merge button is disabled', () => {
  assert.match(planFilePanel({ status: 'error', fileName: 'x.json', errors: ['The file is not JSON.'] }), /<li>The file is not JSON\.<\/li>/);
  const diff = diffImport(plan, EMPTY);
  assert.match(planFilePanel({ status: 'merging', fileName: 'p.json', plan, diff }), /data-action="plan-merge" disabled/);
});
