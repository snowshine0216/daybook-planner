// Intake grader (T10, deterministic): one pursuit per goal, kind, effort ±25 % where stated, deadline (null when none
// was given: never invented), links verbatim and never invented, nothing invented or dropped.
import { parseIntake } from '../../js/lib/intake.js';

const lower = (s) => String(s ?? '').toLowerCase();
const matchOf = (drafts, e) => drafts.find((d) => e.match.some((k) => lower(d.title).includes(lower(k))));
// Gold may list several accepted readings (Snow, T10 checkpoint): "before Christmas" = 12-24 or 12-25; skill or practice.
const anyOf = (want) => (Array.isArray(want) ? want : [want]);
const named = (want) => anyOf(want).map((w) => w ?? 'none').join(' or ');
const near = (got, want) => Number.isFinite(got) && Math.abs(got - want) <= 0.25 * want;

const goalChecks = (drafts, e) => {
  const d = matchOf(drafts, e);
  if (!d) return [[`${e.match[0]}: found`, false]];
  return [
    [`${e.match[0]}: kind ${named(e.kind)}`, anyOf(e.kind).includes(d.kind)],
    ...('effortHours' in e ? [[`${e.match[0]}: effort ≈ ${e.effortHours}h`, near(d.effortHours, e.effortHours)]] : []),
    ...('deadline' in e ? [[`${e.match[0]}: deadline ${named(e.deadline)}`, anyOf(e.deadline).includes(d.deadline || null)]] : []),
    ...('scheduleType' in e ? [[`${e.match[0]}: scheduleType ${e.scheduleType}`, (d.scheduleType ?? 'one_off') === e.scheduleType]] : []),
    ...('cadence' in e ? [[`${e.match[0]}: cadence ${named(e.cadence)}`, anyOf(e.cadence).includes(d.recurrence?.cadence ?? null)]] : []),
    ...('sessionMinutes' in e ? [[`${e.match[0]}: sessionMinutes ${named(e.sessionMinutes)}`, anyOf(e.sessionMinutes).includes(d.recurrence?.sessionMinutes ?? null)]] : []),
    ...(e.links ?? []).map((l) => [`${e.match[0]}: link ${l}`, (d.resources ?? []).includes(l)]),
  ];
};

// Links in the raw answer that are not in the text, character for character, are invented (the app drops them; the eval counts them).
const invented = (json, text) => (json?.pursuits ?? []).flatMap((p) => (Array.isArray(p?.resources) ? p.resources : [])).filter((l) => !String(text).includes(l));

export const gradeIntake = (c, json) => {
  if (!Array.isArray(json?.pursuits)) return { pass: false, checks: [['json is {pursuits: []}', false]], json: false };
  const { drafts } = parseIntake(json, { text: c.input.text, today: c.input.today });
  const checks = [[`${c.expect.length} pursuit(s), nothing invented or dropped`, drafts.length === c.expect.length],
    ['no invented links', invented(json, c.input.text).length === 0], ...c.expect.flatMap((e) => goalChecks(drafts, e))];
  return { pass: checks.every(([, ok]) => ok), checks, json: true };
};
