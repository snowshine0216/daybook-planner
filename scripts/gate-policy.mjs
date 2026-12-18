import { checkRows, citesType, paths, rowId } from './grade-citations.mjs';
import { verify } from 'node:crypto';

export const requireProof = (ok, message) => { if (!ok) throw new Error(message); };

const STEP_TYPES = new Set(['rules', 'typecheck', 'unit', 'mutate', 'e2e']);
const typeTokens = (item) => (typeof item === 'string' || !item?.evidenceType ? [] : item.evidenceType.split('+').map((t) => t.trim()).filter(Boolean));

const checkEvidenceType = (row, cid, tokens, ids) => {
  for (const tok of tokens) {
    requireProof(citesType(row, tok, ids), `Evidence for ${cid} must cite ${tok}`);
  }
};

const checkCriteria = (rows, criteria, ids) => {
  for (const item of criteria) {
    const cid = typeof item === 'string' ? item : item.id;
    requireProof(typeof item === 'string' || typeTokens(item).length, 'Missing evidence types for ' + cid);
    const hits = rows.filter((row) => rowId(row) === cid);
    requireProof(hits.length > 0, `Missing required criterion: ${cid}`);
    requireProof(hits.length === 1, `Duplicate criterion: ${cid}`);
    checkEvidenceType(hits[0], cid, typeTokens(item), ids);
  }
};

export const checkCriteriaSteps = (criteria, steps = []) => {
  for (const item of criteria) {
    const cid = typeof item === 'string' ? item : item.id;
    for (const tok of typeTokens(item)) {
      if (!STEP_TYPES.has(tok)) continue;
      requireProof(steps.some((s) => s.name === tok && s.ok), `Missing passing step ${tok} for ${cid}`);
    }
  }
};

export const requiredStepLogs = (criteria) => [...new Set([
  'rules', 'typecheck', 'unit', 'mutate', 'e2e',
  ...criteria.flatMap(typeTokens).filter((t) => STEP_TYPES.has(t)),
])];

const parseCriterionRow = (line) => {
  requireProof(/^\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|\s*$/.test(line), `Malformed acceptance criteria row: ${line}`);
  const cells = line.trim().slice(1, -1).split('|').map((c) => c.trim());
  requireProof(cells.length === 4 && cells.every(Boolean) && /^[A-Za-z0-9._-]+$/.test(cells[1]), `Malformed acceptance criteria row: ${line}`);
  return { task: cells[0], id: cells[1], evidenceType: cells[2], outcome: cells[3] };
};

export const criteriaForTask = (markdown, task) => {
  const section = markdown.split(/^## Acceptance criteria registry\s*$/m)[1] ?? '';
  const body = section.split(/^## /m)[0] ?? '';
  const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  requireProof(lines.length >= 2 && /^\|[-:\s|]+\|$/.test(lines[1]), 'Malformed acceptance criteria table header');
  const rows = lines.slice(2).map(parseCriterionRow).filter((r) => r.task === task)
    .map(({ id, evidenceType, outcome }) => ({ id, evidenceType, outcome }));
  requireProof(new Set(rows.map((r) => r.id)).size === rows.length, `Duplicate acceptance criterion for ${task}`);
  return rows;
};

const ACCEPTED_CRITERIA = Object.freeze({
  REFLECT: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10'],
});

export const REQUIRED_TASK_TESTS = Object.freeze({
  REFLECT: [
    { file: 'tests/lib/reflect-fuzz.test.mjs', name: 'V3: seeded completion fuzzing (420 cases, 9 ops incl. independent copy/paste & skip) matches reference' },
    { file: 'tests/lib/reflect-fuzz.test.mjs', name: 'V4: seeded multi-date reflect fuzzing (420 cases, grid customization & reload) preserves siblings & snapshots' },
    { file: 'tests/lib/reflect-fuzz.test.mjs', name: 'V5: seeded calendar, ISO-week & multi-timezone (UTC, Singapore, NY DST) tests match independent reference' },
    { file: 'tests/lib/reflect-models.test.mjs', name: 'V6: bounded Completion model (depth 6) verifies per-occurrence isolation and catches series-keyed counterexample' },
    { file: 'tests/lib/reflect-models.test.mjs', name: 'V6: bounded Two-Tab Reflection model (depth 8, delayed ack & failed write) proves CAS and catches blind LWW' },
    { file: 'tests/lib/reflect-models.test.mjs', name: 'V6: bounded Practice model (depth 6) enforces immutable response wording and catches mutable lookup bug' },
    { file: 'tests/lib/reflect-models.test.mjs', name: 'V6: real temporary Node FS store rejects stale same-tick delayed write, recovers from failed save and restart' },
    { file: 'tests/lib/reflect-shapes.test.mjs', name: 'R1/V7: private completion and reflection markers never leak into plan JSON, Markdown report, or AI contexts' },
    { file: 'tests/lib/reflect-shapes.test.mjs', name: 'R1/V7: scheduler, repair, and all three brief payloads receive public controls and zero private markers' },
  ],
});

const normPath = (p) => String(p ?? '').replaceAll('\\', '/').replace(/^\.\//, '');

export const checkTaskTests = (task, unitResults = []) => {
  const required = REQUIRED_TASK_TESTS[task];
  if (!required) return;
  for (const spec of required) {
    const hits = unitResults.filter((r) => normPath(r.file) === spec.file && r.name === spec.name);
    requireProof(hits.length > 0, `Missing required ${task} test: ${spec.file} :: ${spec.name}`);
    requireProof(hits.length === 1, `Duplicate required ${task} test: ${spec.name}`);
    requireProof(hits[0].status === 'passed', `Required ${task} test did not pass (${hits[0].status}): ${spec.name}`);
  }
};

export const checkRegisteredTaskTests = (unitResults = [], task = null) => {
  const tasks = task ? (REQUIRED_TASK_TESTS[task] ? [task] : []) : Object.keys(REQUIRED_TASK_TESTS);
  const problems = [];
  for (const t of tasks) {
    try { checkTaskTests(t, unitResults); } catch (e) { problems.push(e.message); }
  }
  return { ok: problems.length === 0, tasks, problems };
};

const checkAcceptedInventory = (task, criteria) => {
  if (task === 'TRUST') { requireProof(criteria.length, 'Missing TRUST criterion registry'); return; }
  const required = ACCEPTED_CRITERIA[task];
  if (!required) return;
  const have = new Set(criteria.map((c) => (typeof c === 'string' ? c : c.id)));
  requireProof(have.size > 0, `Missing ${task} criterion registry`);
  const missing = required.filter((id) => !have.has(id));
  requireProof(!missing.length, `Incomplete ${task} criterion registry: missing ${missing.join(', ')}`);
};

export const gradeDetails = ({ files, parents, grade, ids, criteria = [] }) => {
  const header = /^Verdict: PASS\nTask: ([A-Z0-9-]+)\nRun: (\d{8}T\d{6}Z)\nCommit: ([a-f0-9]{40})\nIndependent: yes\n/.exec(grade);
  requireProof(header, 'Expected an independent PASS with a task, run and full commit');
  const [, task, id, commit] = header;
  requireProof(files.length === 1 && files[0] === 'verification/verdicts/' + task + '.md', 'Expected an isolated grade commit');
  requireProof(parents.length === 1 && parents[0] === commit, 'Grade must follow its exact implementation commit');
  const rows = grade.split('\n').filter(line => line.startsWith('|')).slice(2);
  requireProof(rows.length && rows.every(row => /^\|[^|]+\| MET \|\s*[^\s|].*\|$/.test(row)), 'Unmet or missing criteria');
  requireProof(ids.length && ids.every(j => rows.some(row => paths(row).includes(j + '/checks.json'))), 'Missing journey evidence');
  checkAcceptedInventory(task, criteria);
  checkCriteria(rows, criteria, ids);
  if (criteria.length) checkRows(rows, criteria, ids);
  return { task, id, commit };
};

export const pushTargets = input => input.split('\n').filter(Boolean).flatMap(line => {
  const [, sha] = line.split(' ');
  requireProof(/^[0-9a-f]{40}$/.test(sha), 'Invalid push record');
  return /^0+$/.test(sha) ? [] : [sha];
});

export const signedBody = (grade, publicKey) => {
  const match = /\n<!-- daybook-ed25519: ([A-Za-z0-9+/=]+) -->\n$/.exec(grade);
  requireProof(match && publicKey, 'Missing grade signature or public key');
  const body = grade.slice(0, match.index);
  requireProof(verify(null, Buffer.from(body), publicKey, Buffer.from(match[1], 'base64')), 'Invalid grade signature');
  return body;
};
