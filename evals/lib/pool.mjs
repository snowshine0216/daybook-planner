// Run jobs with at most n at a time from one shared queue, so a slow job (a slow model) never holds back the others.
// `stop()` is asked before each job: once true, the remaining jobs are not run and come back as null. Results keep job order.
export const runPool = async (jobs, n, worker, stop = () => false) => {
  const cursor = { next: 0 }; // the queue head, shared by the workers of this one call
  const take = () => (cursor.next < jobs.length ? (cursor.next += 1) - 1 : -1);
  const drain = async (acc) => {
    const i = take();
    if (i < 0) return acc;
    return drain([...acc, [i, stop() ? null : await worker(jobs[i])]]);
  };
  const k = Math.max(1, Math.min(n, jobs.length || 1));
  const done = (await Promise.all(Array.from({ length: k }, () => drain([])))).flat();
  return done.sort((a, b) => a[0] - b[0]).map(([, r]) => r);
};
