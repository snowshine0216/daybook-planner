// Targeted Reflect & F1-F7 correction mutation witnesses (V9, /correct).
export const REFLECT_MUTANTS = [
  {
    witness: { file: 'tests/lib/reflect-shapes.test.mjs', name: 'R1/V7: private completion and reflection markers never leak into plan JSON, Markdown report, or AI contexts' },
    id: 'reflect-export-private-completion', batch: 'reflect', file: 'js/lib/plan-io.js',
    find: 'blocks: (s.items ?? []).filter((i) => i.pursuitId).map(stripPrivate)',
    replace: 'blocks: (s.items ?? []).filter((i) => i.pursuitId)',
    tests: ['tests/lib/reflect-shapes.test.mjs'],
  },
  {
    witness: { file: 'tests/lib/reflect-core.test.mjs', name: 'R5: patchReviewSection preserves sibling sections and increments monotonic rev' },
    id: 'reflect-drop-sibling-section', batch: 'reflect', file: 'js/lib/reviews.js',
    find: '...(existing ?? {}),',
    replace: '',
    tests: ['tests/lib/reflect-core.test.mjs'],
  },
  {
    witness: { file: 'tests/app/reflect-actions.test.mjs', name: 'R5: stale second tab gets visible conflict, preserves draft, and retry merges without clobbering sibling section' },
    id: 'reflect-bypass-rev-increment', batch: 'reflect', file: 'js/lib/reviews.js',
    find: 'rev: existing && Number.isInteger(existing.rev) ? existing.rev + 1 : 1,',
    replace: 'rev: 1,',
    tests: ['tests/app/reflect-actions.test.mjs'],
  },
  {
    witness: { file: 'tests/lib/reflect-core.test.mjs', name: 'R6: next-day experiment appears only on exact next local date, snapshots wording, and never rolls over' },
    id: 'reflect-shift-reminder-date', batch: 'reflect', file: 'js/lib/practice.js',
    find: 'export const nextDayOf = (date) => addDays(date, 1);',
    replace: 'export const nextDayOf = (date) => addDays(date, 2);',
    tests: ['tests/lib/reflect-core.test.mjs'],
  },
  {
    witness: { file: 'tests/lib/reflect-core.test.mjs', name: 'R9/R10: periodExperiments separates unanswered from not-tried; Recall finds user text without canned tips' },
    id: 'reflect-unanswered-as-not-tried', batch: 'reflect', file: 'js/lib/practice.js',
    find: 'outcome: fu ? fu.outcome : null,',
    replace: 'outcome: fu ? fu.outcome : \'not-tried\',',
    tests: ['tests/lib/reflect-core.test.mjs'],
  },
  {
    witness: { file: 'tests/lib/reflect-models.test.mjs', name: 'V6: bounded Practice model (depth 6) enforces immutable response wording and catches mutable lookup bug' },
    id: 'reflect-followup-mutable-text', batch: 'reflect', file: 'js/lib/practice.js',
    find: 'const snapshotText = existingTarget?.followup?.sourceDate === dueItem.sourceDate\n    ? existingTarget.followup.actionText\n    : dueItem.text;',
    replace: 'const snapshotText = dueItem.text;',
    tests: ['tests/lib/reflect-models.test.mjs'],
  },
  {
    witness: { file: 'tests/scripts/gate.test.mjs', name: 'empty or reduced REFLECT criterion registry blocks closure while legacy tasks remain intact (R0/V1)' },
    id: 'gate-reflect-empty-registry', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(!missing.length, `Incomplete ${task} criterion registry: missing ${missing.join(\', \')}`);',
    replace: 'requireProof(true, `Incomplete ${task} criterion registry`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    witness: { file: 'tests/scripts/gate.test.mjs', name: 'checkTaskTests rejects deleted, skipped, or duplicated Reflect deep checks (V1)' },
    id: 'gate-omitted-deep-evidence', batch: 'reflect', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(hits.length > 0, `Missing required ${task} test: ${spec.file} :: ${spec.name}`);',
    replace: 'requireProof(hits.length >= 0, `Missing required ${task} test: ${spec.file} :: ${spec.name}`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    witness: { file: 'tests/lib/completion.test.mjs', name: 'R3: duplicate and recurring materialization start without inherited completion text' },
    id: 'reflect-inherited-completion', batch: 'reflect', file: 'js/lib/recurrence.js',
    find: '  return newItem({\n    title: item.title,\n    date,\n    startMin,\n    durationMin: itemDurationMin(item),\n    category: item.category,\n    notes: item.notes ?? \'\',\n  }, now, id);',
    replace: '  return { ...newItem({\n    title: item.title,\n    date,\n    startMin,\n    durationMin: itemDurationMin(item),\n    category: item.category,\n    notes: item.notes ?? \'\',\n  }, now, id), completion: item.completion ?? null };',
    tests: ['tests/lib/completion.test.mjs'],
  },
  {
    witness: { file: 'tests/app/completion-actions.test.mjs', name: 'F1: switching tasks isolates completion drafts, keeps Alpha recoverable, and guards delayed save/toggle' },
    id: 'completion-dismiss-other-prompt', batch: 'reflect', file: 'js/app/completion-actions.js',
    find: '...(s.completionPrompt?.id === id ? { completionPrompt: null } : {}),',
    replace: 'completionPrompt: null,',
    tests: ['tests/app/completion-actions.test.mjs'],
  },
  {
    witness: { file: 'tests/app/reflect-actions.test.mjs', name: 'F2: refreshed stale tab detects conflict against baseStamp and merges only dirty fields' },
    id: 'reflect-bypass-base-stamp', batch: 'reflect', file: 'js/app/reflect-actions.js',
    find: 'commitDoc(deps, range, next, baseStamp ?? stampOfReview(existing), draft, [`${range.id}:deep`])',
    replace: 'commitDoc(deps, range, next, stampOfReview(existing), draft, [`${range.id}:deep`])',
    tests: ['tests/app/reflect-actions.test.mjs'],
  },
  {
    witness: { file: 'tests/io/preserve.test.mjs', name: 'F1/F2/F4: preserve keeps only dirty controls, supports checkbox/radio, and isolates entity-scoped keys' },
    id: 'preserve-restore-untouched', batch: 'reflect', file: 'js/io/preserve.js',
    find: '.filter((el) => keepKey(el) && isDirty(el))',
    replace: '.filter((el) => keepKey(el))',
    tests: ['tests/io/preserve.test.mjs'],
  },
  {
    witness: { file: 'tests/app/reflect-actions.test.mjs', name: 'F5: reminder cancellation removes owned cue while unrelated edits preserve the other template cue' },
    id: 'reflect-experiment-cancel-ignored', batch: 'reflect', file: 'js/lib/practice.js',
    find: 'return owns ? null : (existing ?? null);',
    replace: 'return existing ?? null;',
    tests: ['tests/app/reflect-actions.test.mjs', 'tests/lib/reflect-drafts.test.mjs'],
  },
  {
    witness: { file: 'tests/scripts/gate.test.mjs', name: 'F7: checkRegisteredTaskTests and buildVerdict fail closed when a required REFLECT test is omitted without --task' },
    id: 'verify-skip-policy-tests', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'const tasks = task ? (REQUIRED_TASK_TESTS[task] ? [task] : []) : Object.keys(REQUIRED_TASK_TESTS);',
    replace: 'const tasks = task ? (REQUIRED_TASK_TESTS[task] ? [task] : []) : [];',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    "witness": {
      "file": "tests/app/reflect-conflicts.test.mjs",
      "name": "F2: bounded grid form conflict retries preserve disjoint fields, clears and untouched prompts"
    },
    "id": "reflect-grid-full-stale-patch",
    "batch": "reflect",
    "file": "js/app/reflect-events.js",
    "find": "gridPatch(f, cellDraft)",
    "replace": "{ title: val(f, 'cellTitle'), prompt: val(f, 'cellPrompt'), text: val(f, 'text'), custom: true }",
    "tests": [
      "tests/app/reflect-conflicts.test.mjs"
    ]
  },
  {
    "witness": {
      "file": "tests/app/reflect-conflicts.test.mjs",
      "name": "F4: discarding a conflict clears only its exact submitted draft keys"
    },
    "id": "reflect-discard-unrelated-drafts",
    "batch": "reflect",
    "file": "js/app/reflect-actions.js",
    "find": "(s.reflectStatus?.[range.id]?.clearKeys ?? []).reduce((drafts, key) => clearDraft(drafts, key), s.drafts ?? {})",
    "replace": "Object.fromEntries(Object.entries(s.drafts ?? {}).filter(([key]) => !key.startsWith(`${range.id}:`)))",
    "tests": [
      "tests/app/reflect-conflicts.test.mjs"
    ]
  },
];
