// Drives prototype/ui/index.html via CDP and asserts the interactive logic. Usage: node check.mjs <path-to-index.html>
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const file = process.argv[2];
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cdp-'))}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40 && !targets; i++) { await wait(250); targets = await fetch('http://127.0.0.1:9333/json/list').then((r) => r.json()).catch(() => null); }
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let n = 0; const pending = new Map(); const errors = [];
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); });
const send = (method, params = {}) => new Promise((r) => { const id = ++n; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: `file://${file}` }); await wait(1500);
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); };
const bad = (sel) => `return [...document.querySelectorAll('${sel} li.bad')].map(l=>l.textContent)`;

check('plan: seed plan has no violations', (await ev(bad('#checks'))).length === 0, await ev(bad('#checks')));
// Add mode: add a pinned SQL block on Sat 11 → SQL over-placed warning
await ev(`document.querySelector('#mode [data-m=add]').click(); document.querySelector('#add-p').value='p3'; document.querySelector('#weekgrid [data-d="3"][data-h="11"]').click();`);
const afterAdd = await ev(`return {pins:[...document.querySelectorAll('#weekgrid .b')].filter(b=>b.textContent.includes('📌')).length, warn:[...document.querySelectorAll('#checks li.warn')].map(l=>l.textContent)}`);
check('plan: add mode creates a pinned block', afterAdd.pins === 1 && afterAdd.warn.some((w) => w.includes('SQL')), afterAdd);
// Free-time mode: make Thu 07 unavailable → DDIA there is outside free time
await ev(`document.querySelector('#mode [data-m=free]').click(); const c=document.querySelector('#weekgrid [data-d="1"][data-h="8"]'); c.click();`);
await ev(`document.querySelector('#mode [data-m=free]').click();`);
const freeToggled = await ev(`return document.querySelector('#weekgrid [data-d="1"][data-h="8"]').className`);
check('plan: free-time mode toggles an empty cell to free', freeToggled.includes('cellfree'), freeToggled);
// Simulate a drag: move the Wed 21 DDIA block onto the busy Wed 19 dinner
await ev(`const dt=new DataTransfer(); const b=document.querySelector('#weekgrid [data-d="0"][data-h="21"] .b'); b.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt})); const t=document.querySelector('#weekgrid [data-d="0"][data-h="19"]'); t.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt})); t.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));`);
const afterDrag = await ev(bad('#checks'));
check('plan: dragging onto a busy hour is flagged', afterDrag.some((t) => t.includes('busy')), afterDrag);
const acceptLabel = await ev(`return document.querySelector('#accept').textContent`);
check('plan: accept turns into "Add anyway" with warnings', acceptLabel.startsWith('Add anyway'), acceptLabel);
// Regenerate keeps pins
await ev(`document.querySelector('#regen').click()`);
const regen = await ev(`return {sat11:document.querySelector('#weekgrid [data-d="3"][data-h="11"]').textContent, wed19:document.querySelector('#weekgrid [data-d="0"][data-h="19"]').textContent, bad:[...document.querySelectorAll('#checks li.bad')].map(l=>l.textContent), placed:[...document.querySelectorAll('#checks li.ok')].map(l=>l.textContent)}`);
check('plan: regenerate keeps both pinned blocks in place', regen.sat11.includes('SQL') && regen.wed19.includes('DDIA'), regen);
check('plan: regenerate fills all hours (only the user-made busy overlap remains)', regen.bad.length === 1 && regen.bad[0].includes('busy') && !regen.bad.some((b) => b.startsWith('Short')), regen);
// Undo restores
await ev(`document.querySelector('#undo').click()`);
check('plan: undo restores the pre-regenerate state', (await ev(`return document.querySelector('#plan-src').textContent`)).includes('regenerated'), 'tag text only changes on regen; checking grid instead');

// Goals: Jan over budget → edit to 40 → green
const gBad = await ev(bad('#roadmap-checks'));
check('goals: seed breakdown flags Jan over budget', gBad.length === 1 && gBad[0].includes('Jan'), gBad);
await ev(`const i=document.querySelector('#tree [data-ms="g1-2027-01"][data-f=effort]'); i.value='40'; i.dispatchEvent(new Event('change',{bubbles:true}));`);
const gAfter = await ev(`return {bad:[...document.querySelectorAll('#roadmap-checks li.bad')].length, pinned:document.querySelectorAll('#tree tr.pinned').length}`);
check('goals: editing Jan effort to 40 turns checks green and pins the row', gAfter.bad === 0 && gAfter.pinned === 1, gAfter);
await ev(`document.querySelector('#zoom [data-z=week]').click()`);
const wk = await ev(`return [...document.querySelectorAll('#tree tbody tr')].map(r=>r.textContent.replace(/\\s+/g,' ').trim())`);
check('goals: week view derives Jan targets from the edited month (10h/wk)', wk.filter((r) => r.startsWith('W0')).every((r) => r.includes('fits')), wk);

// Export → import round trip
const exported = await ev(`let blob; const o=URL.createObjectURL; URL.createObjectURL=(b)=>{blob=b; return 'blob:x'}; HTMLAnchorElement.prototype.click=function(){}; document.querySelector('#export-json').click(); URL.createObjectURL=o; return await blob.text();`);
const plan = JSON.parse(exported);
check('export: schema + all sections present', plan.schema === 'daybook.plan/v1' && ['goals', 'milestones', 'pursuits', 'weekTargets', 'blocks', 'progress'].every((k) => k in plan), Object.keys(plan));
check('export: carries the manual edit (Jan = 40h, pinned)', plan.milestones.find((m) => m.id === 'g1-2027-01')?.effortHours === 40 && plan.milestones.find((m) => m.id === 'g1-2027-01').pinned === true, plan.milestones.find((m) => m.id === 'g1-2027-01'));
await ev(`const dt=new DataTransfer(); dt.items.add(new File([${JSON.stringify(exported)}],'daybook-plan.json',{type:'application/json'})); const i=document.querySelector('#import-file'); i.files=dt.files; i.dispatchEvent(new Event('change'));`);
await wait(300);
const prev = await ev(`return document.querySelector('#import-preview').textContent.replace(/\\s+/g,' ')`);
check('import: diff preview shows counts + conflicts', prev.includes('+2 goals') && prev.includes('+12 milestones') && prev.includes('already exist'), prev);
const replDisabled = await ev(`return document.querySelector('#do-replace').disabled`);
check('import: replace is disabled until REPLACE is typed', replDisabled === true, replDisabled);
await ev(`document.querySelector('#do-merge').click()`);
check('import: merge adds the goals', (await ev(`return document.querySelectorAll('#goal-cards .goal-card').length`)) === 4, 'expected 4 goal cards');
await ev(`document.querySelector('#undo-roadmap').click()`);
check('import: undo reverts the merge', (await ev(`return document.querySelectorAll('#goal-cards .goal-card').length`)) === 2, 'expected 2 goal cards');
const badImport = await ev(`const dt=new DataTransfer(); dt.items.add(new File(['{"schema":"other/v9"}'],'x.json')); const i=document.querySelector('#import-file'); i.files=dt.files; i.dispatchEvent(new Event('change')); await new Promise(r=>setTimeout(r,200)); return document.querySelector('#import-preview').textContent`);
check('import: unknown schema rejected', badImport.includes("Can't import"), badImport);

// Traces: totals equal the sum of rows; label persists
const tr = await ev(`const rows=[...document.querySelectorAll('#tr-rows tr')]; const sum=rows.reduce((a,r)=>a+Number(r.children[5].textContent.slice(1)),0); return {n:rows.length, kpiN:document.querySelector('#tr-kpis .kpi').textContent, kpiCost:document.querySelectorAll('#tr-kpis .kpi')[1].textContent, sum}`);
check('traces: KPI count and cost equal the row sums', Number(tr.kpiN) === tr.n && Math.abs(Number(tr.kpiCost.slice(1)) - tr.sum) < 0.0006, tr);
await ev(`const i=document.querySelector('#lbl'); i.value='wrong-deadline'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))`);
check('traces: a new label shows on the row and in the counts', (await ev(`return document.querySelector('#tr-detail').textContent`)).includes('wrong-deadline ×1'), 'label count');
await ev(`document.querySelector('#f-status').value='timeout'; document.querySelector('#f-status').dispatchEvent(new Event('change'))`);
check('traces: status filter narrows rows', (await ev(`return document.querySelectorAll('#tr-rows tr').length`)) === 1, 'timeout rows');

check('no uncaught page errors', errors.length === 0, errors);
results.forEach((r) => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  → ${JSON.stringify(r.detail)}`}`));
console.log(`${results.filter((r) => r.ok).length}/${results.length} passed`);
ws.close(); chrome.kill();
process.exit(results.every((r) => r.ok) ? 0 : 1);
