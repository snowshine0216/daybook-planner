// T3 re-grade N3/N6: pins and busy events are input too, and are checked before scheduling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inputErrors } from '../../js/lib/schedule-input.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import { validateSchedule } from '../../js/lib/schedule.js';
import * as F from './schedule.fixtures.mjs';

const pin = { pursuitId: 'p1', date: '2026-12-16', slot: 21, hours: 1 };

test('good input with good pins has no errors', () => {
  assert.deepEqual(inputErrors({ ...F.CASE_A, pins: [pin] }), []);
});

test('malformed, orphaned or duplicate pins and malformed busy lists are input errors, never crashes', () => {
  const bad = {
    'pins not a list': { pins: 'x' }, 'busy not a list': { busy: 'x' },
    'pin with a fractional slot': { pins: [{ ...pin, slot: 19.5 }] }, 'pin past midnight': { pins: [{ ...pin, slot: 23, hours: 2 }] },
    'pin on an impossible date': { pins: [{ ...pin, date: '2026-02-30' }] }, 'pin for an unknown pursuit': { pins: [{ ...pin, pursuitId: 'ghost' }] },
    'the same pin twice': { pins: [pin, { ...pin }] },
  };
  Object.entries(bad).forEach(([name, patch]) => {
    const input = { ...F.CASE_A, ...patch };
    assert.ok(inputErrors(input).length > 0, name);
    assert.ok(greedySchedule(input).errors?.length > 0, name);
    assert.ok(validateSchedule(input, F.GOOD_A).every((v) => v.code === 'input'), name);
  });
});
