// Privacy-safe Daybook incident sanitizer, deduplicated fixture promoter and replay check (F03, F04, F05).
import { createHash } from 'node:crypto';
import { existsSync, realpathSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { validateSchedule } from '../js/lib/schedule.js';

import { readInput, readProposal, readIncident, VIOLATIONS } from './incident-schema.mjs';
import { parseProposal } from '../js/lib/schedule-prompt.js';

export const isIncidentCaptureEnabled = (env = process.env) => env.DAYBOOK_INCIDENT_CAPTURE !== '0';

// Unknown references get synthetic u IDs too; they still exercise unknown_pursuit.
const remap = (input, proposal) => {
  const known = new Map(input.pursuits.map((p, i) => [p.id, `${p.scheduleType === 'recurring' ? 'r' : 'p'}${i + 1}`]));
  const refs = [...input.pursuits.map((p) => p.after), ...(input.pins ?? []).map((b) => b.pursuitId),
    ...(proposal.blocks ?? []).map((b) => b.pursuitId), ...(proposal.unscheduled ?? []).map((b) => b.pursuitId)].filter((x) => x !== undefined);
  const unknown = [...new Set(refs.filter((x) => !known.has(x)))];
  const ids = new Map([...known, ...unknown.map((x, i) => [x, `u${i + 1}`])]);
  const block = (b) => ({ ...b, pursuitId: ids.get(b.pursuitId) });
  return {
    input: { ...input, pursuits: input.pursuits.map((p) => ({ ...p, id: ids.get(p.id), ...(p.after !== undefined ? {after:ids.get(p.after)} : {}) })),
      ...(input.pins ? {pins:input.pins.map(block)} : {}) },
    proposal: { ...proposal, blocks: proposal.blocks.map(block), unscheduled: (proposal.unscheduled ?? []).map(block) },
  };
};

const parseJson = (text, code) => {
  if (typeof text !== 'string') throw new Error(code);
  try { return JSON.parse(text); } catch { throw new Error(code); }
};

const scheduleData = (trace) => {
  if (trace.type !== 'trace') return trace;
  if (!['schedule.propose','schedule.repair'].includes(trace.job)) throw new Error('not a schedule trace');
  const message = trace.request?.messages?.find((m) => m.role === 'user');
  const expectedViolation = trace.outcome?.validator?.codes?.find((code) => VIOLATIONS.includes(code));
  if (!expectedViolation) throw new Error('trace requires a folded validator outcome');
  const proposal = parseProposal(parseJson(trace.response?.text, 'invalid_response_json'));
  if (!proposal) throw new Error('trace has no replayable schedule proposal');
  return { input: parseJson(message?.content, 'invalid_request_json'), proposal, expectedViolation };
};

export const sanitizeScheduleIncident = (rawTrace, { enabled = true } = {}) => {
  if (!enabled) return null;
  const raw = scheduleData(rawTrace);
  const mapped = remap(raw.input, raw.proposal);
  return parseScheduleIncident({ version:1, scenario: raw.scenario ?? 'schedule-incident', expectedViolation:raw.expectedViolation,
    input:readInput(mapped.input, false), proposal:readProposal(mapped.proposal, false) });
};

export const parseScheduleIncident = (raw) => readIncident(raw, true);

export const parseIncidentEnvelope = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid incident envelope');
  const keys = Object.keys(raw);
  if (keys.length !== 2 || !Object.hasOwn(raw, 'id') || !Object.hasOwn(raw, 'incident')) {
    throw new Error('unexpected incident envelope fields');
  }
  const incident = parseScheduleIncident(raw.incident);
  if (typeof raw.id !== 'string' || raw.id !== incidentFixtureId(incident)) throw new Error('incident envelope id mismatch');
  return { id: raw.id, incident };
};

export const incidentFixtureId = (raw) => {
  const inc = parseScheduleIncident(raw);
  const hash = createHash('sha256').update(JSON.stringify(inc)).digest('hex').slice(0, 12);
  return `daybook-${inc.scenario}-${hash}`;
};

const safeDestination = outDir => {
  const abs = resolve(outDir);
  let parent = abs;
  while (!existsSync(parent)) parent = dirname(parent);
  const destination = resolve(realpathSync(parent), relative(parent, abs));
  const forbidden = /(^|\/)(evals\/gold|gold\.lock)(\/|$)/i;
  if ([abs, destination].some(p => forbidden.test(p.replaceAll('\\', '/')))) {
    throw new Error('incident fixture promotion cannot write into evals/gold');
  }
  return destination;
};

export const promoteDaybookIncident = (raw, outDir) => {
  const inc = parseScheduleIncident(raw);
  const abs = safeDestination(outDir);
  const id = incidentFixtureId(inc);
  const filePath = join(abs, `${id}.json`);
  const serialized = `${JSON.stringify({ id, incident: inc }, null, 2)}\n`;
  mkdirSync(abs, { recursive: true });
  try {
    writeFileSync(filePath, serialized, { encoding:'utf8', flag:'wx' });
    return { id, path:filePath, created:true, deduplicated:false };
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (readFileSync(filePath,'utf8') !== serialized) throw new Error('existing incident fixture differs; review before recovery');
    return { id, path:filePath, created:false, deduplicated:true };
  }
};

export const replayDaybookIncident = (raw, validator = validateSchedule) => {
  const inc = parseScheduleIncident(raw);
  const codes = validator(inc.input, inc.proposal).map((v) => v.code);
  return { ok: codes.includes(inc.expectedViolation), codes };
};
