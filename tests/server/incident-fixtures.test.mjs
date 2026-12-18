// Normal npm test discovers every reviewed promoted fixture; adding JSON needs no test edit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { incidentFixtureId, replayDaybookIncident } from '../../scripts/incident-trace.mjs';
const dir = new URL('../../verification/incidents/', import.meta.url);
const fixtures = readdirSync(dir).filter((name)=>name.endsWith('.json')).sort();
assert.ok(fixtures.length, 'reviewed incident fixtures must exist');
for (const name of fixtures) {
  test(`promoted incident regression: ${name}`, () => {
    const {id,incident} = JSON.parse(readFileSync(join(dir.pathname,name),'utf8'));
    assert.equal(id,incidentFixtureId(incident));
    assert.equal(name,`${id}.json`);
    assert.equal(replayDaybookIncident(incident).ok,true,`validator must detect ${incident.expectedViolation}`);
  });
}
