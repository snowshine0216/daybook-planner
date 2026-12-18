const identity = r => JSON.stringify([r.file, r.name]);
const only = (rows, target) => rows.filter(r => identity(r) === identity(target));

export const provedKill = (target, before, after, code) => {
  if (code !== 1 || before.length === 0 || before.length !== after.length) return false;
  if (before.some(r => r.status !== 'passed') || only(before, target).length !== 1) return false;
  const expected = before.map(identity).sort();
  if (after.map(identity).sort().some((id, i) => expected[i] !== id)) return false;
  if (after.some(r => r.status !== 'passed' && !(r.status === 'failed' && r.assertion === true))) return false;
  const hits = only(after, target);
  return hits.length === 1 && hits[0].status === 'failed';
};
