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
