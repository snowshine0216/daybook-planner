// Regenerate with pins (pure, T7 D10, grade S1). Kept rows = every pinned row, every pursuit with a pinned week target
// (re-grade NEW-1: the target follows its pursuit by meaning), plus the month and goal each hangs from.
// A new row that is the same thing as a kept row (same title; a month: same goal and month) is replaced by the kept row,
// whatever its key; a new row that reuses a kept key for something else gets a fresh key. Children follow both.
const norm = (s) => String(s ?? '').trim().toLowerCase();

export const keptRows = (old) => {
  const targeted = new Set((old.weekTargets ?? []).filter((t) => t.pinned).map((t) => t.pursuitKey));
  const pursuits = old.pursuits.filter((p) => p.pinned || targeted.has(p.key));
  const msKeys = new Set([...old.milestones.filter((m) => m.pinned).map((m) => m.key), ...pursuits.map((p) => p.milestoneKey)]);
  const milestones = old.milestones.filter((m) => msKeys.has(m.key));
  const goalKeys = new Set([...old.goals.filter((g) => g.pinned).map((g) => g.key), ...milestones.map((m) => m.goalKey)]);
  return { goals: old.goals.filter((g) => goalKeys.has(g.key)), milestones, pursuits };
};

const freeKey = (key, taken) => `${key}-${Array.from({ length: taken.size + 2 }, (_, i) => i + 2).find((i) => !taken.has(`${key}-${i}`))}`;

// Walk the new rows in order: a twin of a kept row puts the kept row in its place; others keep or change their key.
const place = (fresh, kept, same) => {
  const start = { rows: [], map: {}, used: new Set(), taken: new Set(kept.map((k) => k.key)) };
  const out = fresh.reduce((acc, f) => {
    const k = kept.find((x) => !acc.used.has(x.key) && same(f, x));
    if (k) return { ...acc, rows: [...acc.rows, k], map: { ...acc.map, [f.key]: k.key }, used: new Set([...acc.used, k.key]) };
    const key = acc.taken.has(f.key) ? freeKey(f.key, acc.taken) : f.key;
    return { ...acc, rows: [...acc.rows, { ...f, key }], map: { ...acc.map, [f.key]: key }, taken: new Set([...acc.taken, key]) };
  }, start);
  return { rows: [...out.rows, ...kept.filter((k) => !out.used.has(k.key))], map: out.map };
};

const via = (map, key) => map[key] ?? key;

// A kept row's prerequisite is found again by the old prerequisite's title (re-grade NEW-2), else left for the checks.
const keptAfter = (x, rows, old) => {
  const title = norm(old.pursuits.find((o) => o.key === x.after)?.title);
  const twin = title ? rows.find((r) => r.key !== x.key && norm(r.title) === title) : null;
  return twin ? { ...x, after: twin.key } : x;
};
const linkAfter = (rows, kept, map, old) => rows.map((x) => (!x.after ? x : kept.includes(x) ? keptAfter(x, rows, old) : { ...x, after: via(map, x.after) }));

export const mergePins = (fresh, old) => {
  const kept = keptRows(old);
  const g = place(fresh.goals, kept.goals, (f, k) => norm(f.title) === norm(k.title));
  const ms = fresh.milestones.map((m) => ({ ...m, goalKey: via(g.map, m.goalKey) }));
  const m = place(ms, kept.milestones, (f, k) => f.goalKey === k.goalKey && f.month === k.month);
  const ps = fresh.pursuits.map((p) => ({ ...p, milestoneKey: via(m.map, p.milestoneKey) }));
  const p = place(ps, kept.pursuits, (f, k) => norm(f.title) === norm(k.title));
  const pursuits = linkAfter(p.rows, kept.pursuits, p.map, old);
  const keys = new Set(pursuits.map((x) => x.key));
  return { ...fresh, goals: g.rows, milestones: m.rows, pursuits, weekTargets: (old.weekTargets ?? []).filter((t) => t.pinned && keys.has(t.pursuitKey)) };
};
