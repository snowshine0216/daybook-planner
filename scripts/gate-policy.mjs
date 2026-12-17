import { verify } from 'node:crypto';

export const requireProof = (ok, message) => { if (!ok) throw new Error(message); };

const EVIDENCE_RE = {
  rules: /rules\.log/,
  typecheck: /typecheck\.log/,
  unit: /unit\.log|unit-results\.json/,
  mutate: /mutate\.log/,
  e2e: /checks\.json|e2e\.log|playwright\.json/,
  gate: /verdict\.json|gate|complete/,
};
const STEP_TYPES = new Set(['rules', 'typecheck', 'unit', 'mutate', 'e2e']);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cellAt = (row, idx) => (row.split('|')[idx] ?? '').trim();
const matchesCriterion = (cell, id) => new RegExp(`(?:^|[\\s\\[(])${escapeRe(id)}(?=$|[\\s\\]):—–-])`).test(cell);
const typeTokens = (item) => (typeof item === 'string' || !item?.evidenceType ? [] : item.evidenceType.split('+').map((t) => t.trim()).filter(Boolean));

const checkEvidenceType = (row, cid, tokens) => {
  const evidence = cellAt(row, 3);
  for (const tok of tokens) {
    const re = EVIDENCE_RE[tok];
    if (re) requireProof(re.test(evidence), `Evidence for ${cid} must cite ${tok}`);
  }
};

const checkCriteria = (rows, criteria) => {
  for (const item of criteria) {
    const cid = typeof item === 'string' ? item : item.id;
    const hits = rows.filter((row) => matchesCriterion(cellAt(row, 1), cid));
    requireProof(hits.length > 0, `Missing required criterion: ${cid}`);
    requireProof(hits.length === 1, `Duplicate criterion: ${cid}`);
    checkEvidenceType(hits[0], cid, typeTokens(item));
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
  'rules', 'unit', 'e2e',
  ...criteria.flatMap(typeTokens).filter((t) => STEP_TYPES.has(t)),
])];

export const criteriaForTask = (markdown, task) => {
  const section = markdown.split(/^## Acceptance criteria registry\s*$/m)[1] ?? '';
  const body = section.split(/^## /m)[0] ?? '';
  return body.split('\n').map((l) => l.split('|').map((c) => c.trim()))
    .filter((c) => c.length >= 6 && c[1] === task && /^[A-Za-z0-9._-]+$/.test(c[2]))
    .map((c) => ({ id: c[2], evidenceType: c[3], outcome: c[4] }));
};

export const gradeDetails = ({ files, parents, grade, ids, criteria = [] }) => {
  const header = /^Verdict: PASS\nTask: ([A-Z0-9-]+)\nRun: (\d{8}T\d{6}Z)\nCommit: ([a-f0-9]{40})\nIndependent: yes\n/.exec(grade);
  requireProof(header, 'Expected an independent PASS with a task, run and full commit');
  const [, task, id, commit] = header;
  requireProof(files.length === 1 && files[0] === 'verification/verdicts/' + task + '.md', 'Expected an isolated grade commit');
  requireProof(parents.length === 1 && parents[0] === commit, 'Grade must follow its exact implementation commit');
  const rows = grade.split('\n').filter(line => line.startsWith('|')).slice(2);
  requireProof(rows.length && rows.every(row => /^\|[^|]+\| MET \|\s*[^\s|].*\|$/.test(row)), 'Unmet or missing criteria');
  requireProof(ids.length && ids.every(j => rows.some(row => row.includes(j + '/checks.json'))), 'Missing journey evidence');
  checkCriteria(rows, criteria);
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
