import test from 'node:test';
import assert from 'node:assert/strict';
import { createReflectActions } from '../../js/app/reflect-actions.js';
import { reflectForms } from '../../js/app/reflect-events.js';
import { periodRange } from '../../js/lib/dates.js';
import { stampOfReview } from '../../js/lib/reviews.js';
import { DEFAULT_GRID_CELLS } from '../../js/lib/reflect-grid.js';

const range = periodRange('day', '2026-12-18');
const initialCell = { ...DEFAULT_GRID_CELLS[0], text: 'Original answer', custom: false };
const initial = { id: range.id, rev: 1, grid: { cells: [initialCell] } };
const harness = (drafts = {}) => {
  let server = initial;
  let state = { cursor: range.start, reviewKind: 'day', reviews: [server], settings: [], drafts };
  const getState = () => state;
  const setState = (update) => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
  const api = createReflectActions({ getState, setState, now: () => '2026-12-18T12:00:00Z', toast: () => {},
    putIf: async (_name, doc, stamp) => {
      if (stamp !== stampOfReview(server)) { setState({ reviews: [server] }); return false; }
      server = doc; setState({ reviews: [server] }); return true;
    },
  });
  return { api, getState, setState, forms: reflectForms({ getState, reflect: api }), server: () => server,
    external: (patch) => { server = { ...server, rev: server.rev + 1, grid: { cells: [{ ...server.grid.cells[0], ...patch }] } }; },
    refresh: () => setState({ reviews: [server] }),
  };
};

const form = (values) => ({ dataset: { cell: 'c1' }, elements: {
  namedItem: (name) => ({ value: ({ cellTitle: initialCell.title, cellPrompt: initialCell.prompt,
    text: initialCell.text, nextAction: '', ...values })[name], checked: false }),
} });
const draft = (dirty) => ({ baseStamp: '1', dirty });
const cellKey = `${range.id}:grid:c1`;

const mappings = { cellTitle: 'title', cellPrompt: 'prompt', text: 'text' };
const gridCases = () => Object.entries(mappings).flatMap(([localName, field]) =>
  Object.values(mappings).filter((f) => f !== field).flatMap((otherField) =>
    [false, true].flatMap((refreshed) => (field === 'title' ? ['A heading'] : ['A value', ''])
      .map((value) => ({ localName, field, otherField, refreshed, value })))));

const checkGridCase = async ({ localName, field, otherField, refreshed, value }) => {
  const h = harness({ [cellKey]: draft({ [localName]: value }) });
  h.external({ [otherField]: 'B acknowledged' });
  if (refreshed) h.refresh();
  assert.equal(await h.forms['reflect-grid'](form({ [localName]: value })), false);
  assert.equal(h.getState().reflectStatus[range.id].conflict, true);
  assert.equal(h.server().grid.cells[0][otherField], 'B acknowledged');
  assert.equal(await h.api.retryConflict(range), true);
  const saved = h.server().grid.cells[0];
  assert.equal(saved[otherField], 'B acknowledged', `F2 lost ${otherField} when editing ${field}`);
  assert.equal(saved[field], value);
  for (const untouched of Object.values(mappings).filter((f) => ![field, otherField].includes(f))) {
    assert.equal(saved[untouched], initialCell[untouched]);
  }
};

// Exercises the actual form adapter, CAS action, conflict state and retry for every finite case.
test('F2: bounded grid form conflict retries preserve disjoint fields, clears and untouched prompts', async (t) => {
  const cases = gridCases();
  for (const scenario of cases) await checkGridCase(scenario);
  assert.equal(cases.length, 20);
  t.diagnostic(`F2 grid bounded cases=${cases.length}; 3 fields; both orders; refresh/no refresh; explicit clears; every case observes conflict+retry`);
});

test('F2: grid answer submission does not claim custom labels and same-field writes require visible conflict', async () => {
  const h = harness({ [cellKey]: draft({ text: 'A answer' }) });
  h.external({ text: 'B answer' });
  assert.equal(await h.forms['reflect-grid'](form({ text: 'A answer' })), false);
  assert.equal(h.server().grid.cells[0].text, 'B answer');
  assert.deepEqual(h.getState().reflectStatus[range.id].draft.patch, { text: 'A answer' });
  assert.equal(await h.api.retryConflict(range), true);
  assert.equal(h.server().grid.cells[0].text, 'A answer');
  assert.equal(h.server().grid.cells[0].custom, false);
});

