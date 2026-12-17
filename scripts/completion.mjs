// Independent review is an attestation. Only accept a report tied to this exact run.
export const canClose = (run, grade, task, id, head) => {
  if (run.verdict !== 'PASS' || run.dirty !== false || run.grep || run.commit !== head) return false;
  if (run.mode === 'fast' || run.corrections?.ok === false) return false;
  if (run.task !== task || run.runId !== id) return false;
  const header = ['Verdict: PASS', 'Task: ' + task, 'Run: ' + id, 'Commit: ' + head, 'Independent: yes'];
  const lines = grade.trim().split(/\r?\n/);
  if (!header.every((line, i) => lines[i] === line)) return false;
  return lines.some(line => /^\|[^|]+\| MET \|\s*[^\s|]+.*\|$/.test(line))
    && !lines.some(line => /\|\s*(NOT MET|NOT PROVEN|FAIL)\s*\||^Verdict: FAIL/.test(line));
};
