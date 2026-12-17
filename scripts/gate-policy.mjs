import { verify } from 'node:crypto';

export const requireProof = (ok, message) => { if (!ok) throw new Error(message); };

export const gradeDetails = ({ files, parents, grade, ids }) => {
  const header = /^Verdict: PASS\nTask: ([A-Z0-9-]+)\nRun: (\d{8}T\d{6}Z)\nCommit: ([a-f0-9]{40})\nIndependent: yes\n/.exec(grade);
  requireProof(header, 'Expected an independent PASS with a task, run and full commit');
  const [, task, id, commit] = header;
  requireProof(files.length === 1 && files[0] === 'verification/verdicts/' + task + '.md', 'Expected an isolated grade commit');
  requireProof(parents.length === 1 && parents[0] === commit, 'Grade must follow its exact implementation commit');
  const rows = grade.split('\n').filter(line => line.startsWith('|')).slice(2);
  requireProof(rows.length && rows.every(row => /^\|[^|]+\| MET \|\s*[^\s|].*\|$/.test(row)), 'Unmet or missing criteria');
  requireProof(ids.length && ids.every(j => rows.some(row => row.includes(j + '/checks.json'))), 'Missing journey evidence');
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
