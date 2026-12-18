// Targeted mutation catalog for Daybook (C09, D7): scheduling/time/recurrence, gate policy, and Reflect batches.
import { REFLECT_MUTANTS } from './mutants-reflect.mjs';

export const MUTANTS = [
  {
    witness: { file: 'tests/lib/schedule-reference.test.mjs', name: 'differential exact check: small feasible & infeasible cases agree with independent reference (C08)' },
    id: 'greedy-generated-overlap', batch: 'scheduling', file: 'js/lib/greedy.js',
    find: "return { blocks, unscheduled: best.unscheduled, notes: 'Placed by the rule-based scheduler.' };",
    replace: "return { blocks: blocks.map(b => ({ ...b, slot: 9, startMin: 540, start: '09:00' })), unscheduled: best.unscheduled, notes: 'Mutant collapses sessions to 09:00.' };",
    tests: ['tests/lib/schedule-reference.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/time.test.mjs", "name": "parseClock parses HH:MM and H:MM and rejects invalid clocks"},
    id: 'time-midnight-parse', batch: 'scheduling', file: 'js/lib/time.js',
    find: 'if (h === 24 && min === 0) return /** @type {MinuteOfDay} */ (DAY_MINUTES);',
    replace: 'if (h === 24 && min === 0) return null;',
    tests: ['tests/lib/time.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/time.test.mjs", "name": "clampDurationMin enforces 5..720 and never crosses midnight"},
    id: 'time-clamp-midnight', batch: 'scheduling', file: 'js/lib/time.js',
    find: 'Math.min(MAX_DURATION, Math.max(1, DAY_MINUTES - /** @type {number} */ (startMin)))',
    replace: 'MAX_DURATION',
    tests: ['tests/lib/time.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/schedule-minute-fuzz.test.mjs", "name": "availability precedence honors override > last matching range > default template (C07)"},
    id: 'avail-override-precedence', batch: 'scheduling', file: 'js/lib/availability.js',
    find: 'if (input.overrides && Object.hasOwn(input.overrides, date)) return input.overrides[date];',
    replace: 'if (false && input.overrides) return input.overrides[date];',
    tests: ['tests/lib/schedule-minute-fuzz.test.mjs', 'tests/lib/schedule.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/recurrence.test.mjs", "name": "deleteOneOccurrence adds exception so the deleted day never reappears; deleteFuture preserves past and done"},
    id: 'recurrence-skip-exceptions', batch: 'scheduling', file: 'js/lib/recurrence.js',
    find: '.filter((d) => !skip.has(d) && matches(series, d))',
    replace: '.filter((d) => matches(series, d))',
    tests: ['tests/lib/recurrence.test.mjs', 'tests/lib/schedule-minute-fuzz.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/schedule.test.mjs", "name": "known-bad: real qwen output with 3h on a 2h-cap day is caught"},
    id: 'schedule-daily-cap', batch: 'scheduling', file: 'js/lib/schedule.js',
    find: 'return mins + used > cap ? [v(\'daily_cap\',',
    replace: 'return mins + used > cap + 60 ? [v(\'daily_cap\',',
    tests: ['tests/lib/schedule.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/schedule.test.mjs", "name": "pins must be kept exactly; violations caused only by a pin are marked pin (the user, not the LLM)"},
    id: 'schedule-pins-kept', batch: 'scheduling', file: 'js/lib/schedule.js',
    find: 'effort, pinsKept, gaveUp',
    replace: 'effort, gaveUp',
    tests: ['tests/lib/schedule.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/schedule.test.mjs", "name": "validateSchedule rejects duplicate recurring sessions on the same day and wrong recurring days (C09)"},
    id: 'schedule-recurring-dup', batch: 'scheduling', file: 'js/lib/schedule.js',
    find: 'if (seen.has(b.date)) out.push(v(\'recurring_duplicate\',',
    replace: 'if (false && seen.has(b.date)) out.push(v(\'recurring_duplicate\',',
    tests: ['tests/lib/schedule.test.mjs', 'tests/lib/schedule-minute-fuzz.test.mjs'],
  },
  {
    witness: {"file": "tests/lib/schedule.fuzz.test.mjs", "name": "greedy never introduces its own violations (500 random inputs)"},
    id: 'greedy-prereq-order', batch: 'scheduling', file: 'js/lib/greedy.js',
    find: '&& (!earliest || atMin(date, m) >= earliest)',
    replace: '&& true',
    tests: ['tests/lib/schedule.test.mjs', 'tests/lib/schedule.fuzz.test.mjs'],
  },
  {
    witness: {"file": "tests/scripts/gate.test.mjs", "name": "missing or duplicate registered criteria fail even when all supplied rows say MET (C01)"},
    id: 'gate-missing-criterion', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(hits.length > 0, `Missing required criterion: ${cid}`);',
    replace: 'requireProof(hits.length >= 0, `Missing required criterion: ${cid}`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    witness: {"file": "tests/scripts/gate.test.mjs", "name": "missing or duplicate registered criteria fail even when all supplied rows say MET (C01)"},
    id: 'gate-duplicate-criterion', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(hits.length === 1, `Duplicate criterion: ${cid}`);',
    replace: 'requireProof(hits.length >= 1, `Duplicate criterion: ${cid}`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    witness: {"file": "tests/scripts/gate.test.mjs", "name": "registered evidence types must be cited in criterion rows and backed by passing steps (D1/D7)"},
    id: 'gate-evidence-type', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(citesType(row, tok, ids), `Evidence for ${cid} must cite ${tok}`);',
    replace: 'requireProof(true, `Evidence for ${cid} must cite ${tok}`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    witness: {"file": "tests/scripts/gate.test.mjs", "name": "unsigned, edited and untrusted reports cannot pass signature verification"},
    id: 'gate-signature-verify', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(verify(null, Buffer.from(body), publicKey, Buffer.from(match[1], \'base64\')), \'Invalid grade signature\');',
    replace: 'requireProof(Boolean(publicKey), \'Invalid grade signature\');',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    witness: {"file": "tests/scripts/completion.test.mjs", "name": "only a matching independent grade can close a verified clean revision"},
    id: 'gate-fast-mode-reject', batch: 'gate', file: 'scripts/completion.mjs',
    find: 'if (run.mode === \'fast\' || run.corrections?.ok === false) return false;',
    replace: 'if (false && run.mode === \'fast\') return false;',
    tests: ['tests/scripts/completion.test.mjs'],
  },
  {
    witness: {"file": "tests/scripts/corrections.test.mjs", "name": "verifyCorrections rejects skipped or failed unit tests (C02)"},
    id: 'corrections-skipped-reject', batch: 'gate', file: 'scripts/corrections.mjs',
    find: 'const bad = hits.filter((r) => r.status !== \'passed\');',
    replace: 'const bad = hits.filter((r) => r.status === \'failed\');',
    tests: ['tests/scripts/corrections.test.mjs'],
  },
  ...REFLECT_MUTANTS,
];

export const applyMutant = (source, mutant) => {
  if (!source.includes(mutant.find)) throw new Error(`mutant ${mutant.id}: target not found in ${mutant.file}`);
  return source.replace(mutant.find, mutant.replace);
};
