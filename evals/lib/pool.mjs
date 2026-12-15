// Run jobs with at most n at a time (round-robin lanes), in job order per lane. `stop()` is asked before each job:
// once true, the remaining jobs are not run and come back as null. Results keep the job order.
const lane = (items, worker, stop) => items.reduce((p, [i, job]) => p.then(async (acc) => [...acc, [i, stop() ? null : await worker(job)]]), Promise.resolve([]));

export const runPool = async (jobs, n, worker, stop = () => false) => {
  const k = Math.max(1, Math.min(n, jobs.length || 1));
  const lanes = Array.from({ length: k }, (_, l) => jobs.map((j, i) => [i, j]).filter(([i]) => i % k === l));
  const done = (await Promise.all(lanes.map((l) => lane(l, worker, stop)))).flat();
  return done.sort((a, b) => a[0] - b[0]).map(([, r]) => r);
};
