import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createGateway } from '../../server/llm.mjs';
import { createTraceStore } from '../../server/traces.mjs';
import { arrange } from '../../js/lib/plan-flow.js';
import { replayFetch } from '../../server/replay.mjs';
import { replayDaybookIncident } from '../../scripts/incident-trace.mjs';
const root = new URL('../..',import.meta.url).pathname;
const exerciseGateway = async (dir) => {
  const marker = 'arbitrary-private-text-572199';
  const date = '2026-12-14';
  const input = {start:date,days:2,dailyCapHours:4,availability:{weekday:[[9,12]],weekend:[],rawTranscript:marker},busy:[{date,startMin:720,durationMin:30,title:marker}],pursuits:[{id:marker,title:marker,scheduleType:'recurring',cadence:'daily',requiredDates:[date,'2026-12-15'],sessionMinutes:30}]};
  const proposal = {blocks:[{pursuitId:marker,date,start:'09:00',minutes:30},{pursuitId:marker,date,start:'10:00',minutes:30}],unscheduled:[],notes:marker};
  const traces = createTraceStore({dir,now:()=> '2026-12-14T00:00:00Z'});
  const gateway = createGateway({registry:{synthetic:{url:'https://offline.invalid',model:'synthetic',keyEnv:'SYNTHETIC_KEY',provider:'synthetic'}},env:{SYNTHETIC_KEY:'synthetic-only'},traces,fetchFn:replayFetch([{match:'messages',body:{choices:[{message:{content:JSON.stringify(proposal)}}]}}]),now:()=> '2026-12-14T00:00:00Z'});
  const result = await arrange({input,model:'synthetic',clock:()=>0,traceId:'pl_synthetic',call:(job,req)=>gateway.call({...req,job})});
  for (const {id,outcome} of result.outcomes) await traces.update(id,'outcome',outcome);
  return {traces,marker};
};
const verifyPromotion = (run, out, marker) => {
  const first = JSON.parse(run('1',out));
  const second = JSON.parse(run('1',out));
  assert.equal(first.created,true);
  assert.equal(second.deduplicated,true);
  const saved = readFileSync(first.path,'utf8');
  assert.ok(!saved.includes(marker));
  assert.equal(replayDaybookIncident(JSON.parse(saved).incident).ok,true);
};
test('real arrange → gateway → append/outcome fold → CLI → dedup → replay, capture off preserves traces', async () => {
  const dir = mkdtempSync(join(tmpdir(),'daybook-gateway-incident-'));
  try {
    const {traces,marker} = await exerciseGateway(dir);
    const before = await traces.list();
    assert.equal(before.length,2);
    assert.ok(before[0].outcome.validator.codes.includes('recurring_duplicate'));
    const run = (enabled,out) => execFileSync(process.execPath,['scripts/trace-to-test.mjs',before[0].id,'--trace-dir',join(dir,'traces'),'--out-dir',out],{cwd:root,encoding:'utf8',env:{...process.env,DAYBOOK_INCIDENT_CAPTURE:enabled}});
    const out = join(dir,'incidents');
    assert.match(run('0',out),/DISABLED/);
    assert.equal(existsSync(out),false);
    assert.deepEqual(await traces.list(),before);
    verifyPromotion(run,out,marker);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
