import test from 'node:test';
import assert from 'node:assert/strict';
import { checkViewportContainment, checkTitleContainment } from '../../verification/journeys/layout-checks.mjs';

test('checkViewportContainment passes in-frame calendar and fails 1200px mobile overflow (C15)', () => {
  const mobile = { width: 390, height: 844 };
  assert.equal(checkViewportContainment({ x: 8, y: 120, width: 374, height: 420 }, mobile).ok, true);
  const tall = checkViewportContainment({ x: 8, y: 120, width: 374, height: 1200 }, mobile);
  assert.equal(tall.ok, false);
  assert.match(tall.reason, /exceeds 390x844/);
  assert.equal(checkViewportContainment({ x: 8, y: 120, width: 420, height: 300 }, mobile).ok, false);
});

test('checkTitleContainment passes contained titles and fails horizontal or vertical overflow (C15)', () => {
  const slot = { top: 200, bottom: 260, left: 40, right: 360, height: 60 };
  assert.equal(checkTitleContainment({ top: 204, bottom: 252, left: 44, right: 350, height: 48 }, slot).ok, true);
  assert.equal(checkTitleContainment({ top: 204, bottom: 252, left: 44, right: 944, height: 48 }, slot).ok, false);
  assert.equal(checkTitleContainment({ top: 204, bottom: 290, left: 44, right: 350, height: 86 }, slot).ok, false);
});
