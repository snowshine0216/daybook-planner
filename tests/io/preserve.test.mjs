import test from 'node:test';
import assert from 'node:assert/strict';
import { captureDrafts, restoreDrafts } from '../../js/io/preserve.js';

const makeEl = ({ id, type = 'text', value = '', defaultValue = '', checked = false, defaultChecked = false, keep = '' }) => ({
  id, type, value, defaultValue, checked, defaultChecked,
  dataset: { keep },
  tagName: type === 'checkbox' || type === 'radio' ? 'INPUT' : 'TEXTAREA',
});

const makeRoot = (els) => ({
  contains: () => false,
  querySelectorAll: () => els,
  querySelector: (sel) => els.find((e) => sel.includes(e.id) || (e.dataset.keep && sel.includes(e.dataset.keep))) ?? null,
});

test('F1/F2/F4: preserve keeps only dirty controls, supports checkbox/radio, and isolates entity-scoped keys', () => {
  globalThis.document = { activeElement: null };
  globalThis.CSS = { escape: (s) => s };
  const alphaDirty = makeEl({ id: 'comp-acc', value: 'Only for Alpha', defaultValue: '', keep: 'comp:alpha:acc' });
  const untouched = makeEl({ id: 'rv-deep-assumption', value: '', defaultValue: '', keep: '' });
  const box = makeEl({ id: 'rf-remind-day-1', type: 'checkbox', checked: true, defaultChecked: false, keep: 'day-1:remind' });
  const snap = captureDrafts(makeRoot([alphaDirty, untouched, box]));

  const bravo = makeEl({ id: 'comp-acc', value: '', defaultValue: '', keep: 'comp:bravo:acc' });
  const refreshed = makeEl({ id: 'rv-deep-assumption', value: 'Saved by Tab B', defaultValue: 'Saved by Tab B', keep: '' });
  const boxAfter = makeEl({ id: 'rf-remind-day-1', type: 'checkbox', checked: false, defaultChecked: false, keep: 'day-1:remind' });
  restoreDrafts(makeRoot([bravo, refreshed, boxAfter]), snap);

  assert.equal(bravo.value, '');
  assert.equal(refreshed.value, 'Saved by Tab B');
  assert.equal(boxAfter.checked, true);
});
