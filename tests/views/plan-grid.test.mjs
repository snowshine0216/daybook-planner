// Proposed-week grid (T6 grade B1, S3, S5, N5, N7): controls inside every block, no drops in the past, keyboard reachable,
// titles readable without a tooltip, a discard that would lose free-time edits asks first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekGrid } from '../../js/views/plan-grid.js';
import { planWeekPanel } from '../../js/views/plan-week.js';
import * as F from '../lib/schedule.fixtures.mjs';

const a = (extra = {}) => ({ status: 'ready', mode: 'move', model: 'm', input: F.CASE_A, baseline: [], history: [], free: { edits: {} },
  result: { source: 'llm', calls: [], proposal: F.GOOD_A, violations: [] }, ...extra });
const ctx = { today: '2026-12-16', nowHour: 10 };

test('S3: hours already past today are not drop zones; later hours are', () => {
  const out = weekGrid(a(), ctx);
  const cellOf = (slot) => out.match(new RegExp(`<div class="wpc[^>]*data-date="2026-12-16" data-slot="${slot}"[^>]*>`))[0];
  assert.doesNotMatch(cellOf(9), /data-drop/);
  assert.match(cellOf(11), /data-drop="wp"/);
});

test('B1: every block carries its controls in a separate corner element, before the label text', () => {
  const add = weekGrid(a({ mode: 'add' }), ctx);
  const n = F.GOOD_A.blocks.length;
  assert.equal((add.match(/<span class="wpb-ctl"[^>]*><button[^>]*data-action="wp-remove"/g) ?? []).length, n);
  assert.match(add, /<div class="wp-block[^"]*"[^>]*>\s*<span class="wpb-ctl"/);
});

test('S5: blocks are focusable with a full label; in Add / Free modes one cell is in the tab order, the rest by arrows', () => {
  const move = weekGrid(a(), ctx);
  assert.equal((move.match(/class="wp-block[^"]*"[^>]*tabindex="0"/g) ?? []).length, F.GOOD_A.blocks.length);
  assert.match(move, /aria-label="[^"]*DDIA ch\.1-3[^"]*arrows move/);
  const add = weekGrid(a({ mode: 'add' }), ctx);
  assert.equal((add.match(/class="wpc[^"]*"[^>]*tabindex="0"/g) ?? []).length, 1);
  assert.ok((add.match(/tabindex="-1"/g) ?? []).length > 50);
  assert.doesNotMatch(weekGrid(a(), ctx), /class="wpc[^"]*"[^>]*tabindex/);
});

test('N5: a numbered legend under the grid names every pursuit in full; blocks carry the number', () => {
  const out = weekGrid(a(), ctx);
  assert.match(out, /<ol class="wp-legend"/);
  F.CASE_A.pursuits.forEach((p, i) => assert.match(out, new RegExp(`<li[^>]*><b class="wp-n">${i + 1}</b> ${p.title.replace(/[.]/g, '\\.')}`)));
  assert.match(out, /<b class="wp-n">1<\/b>/);
});

test('N7: Discard asks first when free-time edits are not saved', () => {
  const html = (arrangement) => planWeekPanel({ arrangement, planModel: 'm', planCap: 3, ...ctx });
  assert.doesNotMatch(html(a()), /data-action="arrange-discard"[^>]*data-confirm/);
  assert.match(html(a({ free: { edits: { '2026-12-17': [] } } })), /data-action="arrange-discard"[^>]*data-confirm="[^"]*free time/);
});
