// Match complete filenames in the Evidence cell. Never match suffixes of paths or prose.
const pathsIn = text => text.split(/[\s,`()[\];]+/u).map(token => token.replace(/\.$/, '')).filter(Boolean);
const filesByType = {
  rules: ['rules.log'], typecheck: ['typecheck.log'], mutate: ['mutate.log'],
  gate: ['verdict.json'], unit: ['unit.log', 'unit-results.json'], e2e: ['playwright.json', 'e2e.log'],
};
export const cell = (row, index) => row.split('|')[index]?.trim() ?? '';
export const rowId = row => cell(row, 1).split(/\s+[—–]\s+/)[0];
export const paths = row => pathsIn(cell(row, 3));

export const citesType = (row, type, ids) => {
  const allowed = filesByType[type];
  if (!Array.isArray(allowed)) return false;
  const files = type === 'e2e' ? [...allowed, ...ids.map(j => j + '/checks.json')] : allowed;
  return paths(row).some(file => files.includes(file));
};

export const checkRows = (rows, criteria, ids) => {
  const expected = criteria.map(c => typeof c === 'string' ? c : c.id);
  if (new Set(expected).size !== expected.length) throw Error('Duplicate registered criterion');
  for (const row of rows) {
    const id = rowId(row);
    if (!expected.includes(id) && !ids.includes(id)) throw Error('Unknown criterion: ' + id);
    if (row.split('|').length !== 5) throw Error('Expected exactly three grade columns');
  }
  for (const j of ids) {
    const matches = rows.filter(row => rowId(row) === j);
    if (matches.length !== 1 || !paths(matches[0]).includes(j + '/checks.json')) throw Error('Missing or duplicate journey: ' + j);
  }
};
