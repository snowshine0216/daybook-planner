// Price bands per model (T10 grade S3): from each run's trace bands, or for older results from the run's start time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandSummary } from '../../evals/lib/bands.mjs';

const PRICES = { models: {
  'deepseek-flash': { bands: { peak: { input: 2, inputCached: 0.04, output: 8 }, offpeak: { input: 1, inputCached: 0.02, output: 4 } },
    peak: { utcOffsetHours: 8, weekdays: [1, 2, 3, 4, 5], hours: [[9, 12], [14, 18]], holidays: [] } },
  'qwen3.8-flash': { bands: { standard: { input: 0.8, inputCached: 0.8, output: 2.7 } } } } };

test('only models with more than one band are listed; trace bands win, else the traceId start time decides', () => {
  const rows = [{ model: 'deepseek-flash', bands: ['peak'], traceId: 'ev_20261215190518_s01_deepseek-flash_r1' },
    { model: 'deepseek-flash', traceId: 'ev_20261215190518_s02_deepseek-flash_r1' }, { model: 'qwen3.8-flash', traceId: 'ev_20261215190518_s01_q_r1' }];
  assert.deepEqual(bandSummary(rows, PRICES), [{ model: 'deepseek-flash', counts: { peak: 1, offpeak: 1 }, ratio: 2 }]);
});
