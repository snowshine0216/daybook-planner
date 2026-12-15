// Plan file panel on the Goals tab (T8): export the plan or a progress report; import a plan file with a preview,
// then merge (undoable) or replace (one-way door: typed REPLACE). A .md / .txt roadmap goes to the roadmap box.
import { esc } from '../lib/html.js';
import { countText } from '../lib/plan-io.js';

const conflicts = (diff) => (diff.conflicts.length ? `<ul class="warnings">${diff.conflicts
  .map((c) => `<li>A second “${esc(c.title)}” (${c.kind}) will be added: one is already in your plan under another id.</li>`).join('')}</ul>` : '');

// Same id, another title, nothing new under it: the user's version is kept (T8 grade S4).
const kept = (diff) => ((diff.kept ?? []).length ? `<ul class="warnings pf-kept">${diff.kept
  .map((k) => `<li>Kept your ${k.kind} “${esc(k.title)}”: the file calls it “${esc(k.as)}” and brings nothing new under it.</li>`).join('')}</ul>` : '');

const preview = (p) => `<div class="pf-preview" id="plan-import-preview">
  <p><b>${esc(p.fileName)}</b>: ${esc(countText(p.diff.add))}${p.diff.unchanged ? ` · ${p.diff.unchanged} already here` : ''}</p>${conflicts(p.diff)}${kept(p.diff)}
  <div class="row"><button type="button" class="btn accent" data-action="plan-merge"${p.status === 'merging' ? ' disabled' : ''}>Merge into my plan</button>
  <button type="button" class="btn" data-action="plan-import-cancel">Cancel</button></div>
  <details class="pf-replace"><summary>Replace my plan with this file instead…</summary>
  <p class="muted">Your goals, months, pursuits, week targets and plan blocks are replaced by the file's. Weekly focus goals and plain tasks stay. The server keeps a snapshot first.</p>
  <div class="row"><label class="sr" for="plan-replace-typed">Type REPLACE to confirm</label><input id="plan-replace-typed" data-keep autocomplete="off" placeholder="Type REPLACE">
  <button type="button" class="btn danger" data-action="plan-replace">Replace my plan</button></div></details></div>`;

const errors = (p) => `<div class="pf-preview" id="plan-import-preview"><p><b>${esc(p.fileName)}</b> cannot be imported:</p>
  <ul class="warnings">${p.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
  <button type="button" class="btn" data-action="plan-import-cancel">Close</button></div>`;

export const planFilePanel = (p) => `<section class="panel" id="plan-file">
  <h2 class="sec">Plan file</h2>
  <div class="row"><button type="button" class="btn" data-action="plan-export">Export plan (JSON)</button>
  <button type="button" class="btn" data-action="plan-report">Progress report (.md)</button></div>
  <label class="muted pf-import">Import a plan file (.json), or a roadmap (.md / .txt)
  <input type="file" id="plan-import-file" accept=".json,.md,.txt,application/json,text/markdown,text/plain"></label>
  ${p?.status === 'error' ? errors(p) : p ? preview(p) : ''}
</section>`;
