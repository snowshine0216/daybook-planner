import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeScheduleIncident, parseScheduleIncident } from '../../scripts/incident-trace.mjs';
import { buildTrace, foldTraces } from '../../js/lib/traces.js';
import { parseReplayFile } from '../../server/replay.mjs';
const marker = 'unexpected-user-marker-918283';
const input = { start: '2026-12-14', days: 2, dailyCapHours: 4, availability: { weekday: [[9, 12]], weekend: [], notes: marker }, pursuits: [{ id: marker, title: marker, scheduleType: 'recurring', cadence: 'daily', requiredDates: ['2026-12-14','2026-12-15'], sessionMinutes: 30 }] };
const proposal = { blocks: [{ pursuitId: marker, date: '2026-12-14', startMin: 540, durationMin: 30 }, { pursuitId: marker, date: '2026-12-14', startMin: 600, durationMin: 30 }, { pursuitId: marker + '-unknown', date: '2026-12-14', startMin: 660, durationMin: 30 }], unscheduled: [] };
test('folded production trace promotes with no arbitrary marker in any serialized field', () => {
 const trace = buildTrace({ id:'tr_test', job:'schedule.propose', at:'2026-12-14T00:00:00Z', request:{messages:[{role:'user',content:JSON.stringify(input)}]}, response:{text:JSON.stringify(proposal)} });
 const [folded] = foldTraces([trace, {type:'outcome', id:'tr_test',outcome:{validator:{ok:false,codes:['recurring_duplicate']}}}]);
 const incident = sanitizeScheduleIncident(folded);
 assert.ok(!JSON.stringify(incident).includes(marker));
 assert.equal(incident.expectedViolation,'recurring_duplicate');
 assert.match(incident.proposal.blocks[2].pursuitId,/^u\d+$/);
});
test('incident parser rejects nested unknown fields and unsanitized identifiers', () => {
 const cleanInput = {...input, availability:{weekday:[[9,12]],weekend:[]}};
 const incident = sanitizeScheduleIncident({input:cleanInput,proposal,expectedViolation:'recurring_duplicate'});
 assert.throws(()=>parseScheduleIncident({...incident,input:{...incident.input,availability:{...incident.input.availability,notes:marker}}}), /unknown/);
 assert.throws(()=>parseScheduleIncident({...incident,proposal:{...incident.proposal,blocks:[{...incident.proposal.blocks[0],pursuitId:marker}]}}), /invalid/);
});
test('replay parser rejects arbitrary nested envelope extras rather than scanning known canaries only',()=>{
 assert.throws(()=>parseReplayFile({entries:[{match:'x',body:{choices:[],rawTranscript:marker}}]}), /unknown/);
 assert.throws(()=>parseReplayFile({entries:[{match:'x',body:{choices:[{message:{content:'{}',rawTranscript:marker}}]}}]}), /unknown/);
});

test('sanitization retains nested scheduling constraints but removes range labels and all prose', () => {
 const raw = {input:{...input,availability:{byDay:{1:[[9,12]]},ranges:[{from:'2026-12-14',to:'2026-12-15',label:marker,byDay:{1:[[9,12]]}}]},overrides:{'2026-12-14':[[9,12]]},planned:{'2026-12-14':1},pins:[proposal.blocks[0]],busy:[{date:'2026-12-14',slot:12,hours:1,title:marker}]},proposal:{...proposal,unscheduled:[{pursuitId:marker+'-unknown',minutes:30,reason:marker}]},expectedViolation:'recurring_duplicate'};
 const safe = sanitizeScheduleIncident(raw);
 assert.ok(!JSON.stringify(safe).includes(marker));
 assert.equal(safe.input.planned['2026-12-14'],1);
 assert.equal(safe.input.pins[0].pursuitId,'r1');
 assert.equal(safe.proposal.unscheduled[0].pursuitId,'u1');
 assert.equal(safe.proposal.unscheduled[0].minutes,30);
});

test('production trace requires validator outcome and rejects arbitrary strings in allowed numeric fields', () => {
 const trace = buildTrace({id:'tr_test',job:'schedule.propose',at:'2026-12-14T00:00:00Z',request:{messages:[{role:'user',content:JSON.stringify(input)}]},response:{text:JSON.stringify(proposal)}});
 assert.throws(()=>sanitizeScheduleIncident(trace),/folded validator outcome/);
 assert.throws(()=>sanitizeScheduleIncident({input:{...input,days:marker},proposal,expectedViolation:'recurring_duplicate'}),/invalid/);
});

test('promotion cannot reach protected fixture directories through a directory link', async () => {
  const fs = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { promoteDaybookIncident } = await import('../../scripts/incident-trace.mjs');
  const dir = fs.mkdtempSync(join(tmpdir(), 'synthetic-link-'));
  try {
    const gold = join(dir, 'evals', 'gold');
    fs.mkdirSync(gold, { recursive: true });
    fs.symlinkSync(gold, join(dir, 'alias'), 'dir');
    const fixture = sanitizeScheduleIncident({ input, proposal, expectedViolation: 'recurring_duplicate' });
    assert.throws(() => promoteDaybookIncident(fixture, join(dir, 'alias', 'subdir')), /gold/);
    assert.deepEqual(fs.readdirSync(gold), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
