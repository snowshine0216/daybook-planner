// Evidence for journeys (Rule 1): step screenshots + named checks under $RUN_DIR/<journey>/, and a console-error guard.
import { test as base, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const runDir = process.env.RUN_DIR ?? 'test-results/evidence';

const makeCheck = (checks) => {
  const seen = new Set();
  return (name, ok, detail = null) => {
    const named = typeof name === 'string' && name.trim().length > 0 && !seen.has(name);
    if (named) seen.add(name);
    checks.push({ name: typeof name === 'string' ? name : '', ok: named && ok === true, detail });
    expect(named, `unique nonempty check name: ${String(name)}`).toBe(true);
    expect(ok, `${name}: ${JSON.stringify(detail)}`).toBe(true);
  };
};

export const test = base.extend({
  evidence: async ({ page }, use, info) => {
    const dir = join(runDir, info.title.split(' ')[0]);
    mkdirSync(dir, { recursive: true });
    const checks = [];
    const shots = { n: 0 };
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    page.on('response', (r) => { if (r.status() >= 400 && !/fonts\.(googleapis|gstatic)/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const shot = (name, opts = {}) => { shots.n += 1; return page.screenshot({ path: join(dir, `${String(shots.n).padStart(2, '0')}-${name}.png`), ...opts }); };
    await use({ shot, check: makeCheck(checks), dir });
    checks.push({ name: 'no console or page errors', ok: errors.length === 0, detail: errors });
    writeFileSync(join(dir, 'checks.json'), `${JSON.stringify(checks, null, 2)}\n`);
    expect(errors, 'console/page errors').toEqual([]);
  },
});
export { expect };
