// Web Locks coordinate active browser tabs. The browser releases the lock when a tab closes.
export const createCoachLock = (locks) => async (id, run) => {
  if (!locks) throw new Error('Open Daybook in a supported browser to change coach proposals.');
  return locks.request(`daybook:coach:${id}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return false;
    await run();
    return true;
  });
};
