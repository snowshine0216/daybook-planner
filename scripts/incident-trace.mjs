// Privacy-safe Daybook incident sanitizer, deduplicated fixture promoter and replay check (F03, F04, F05).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { validateSchedule } from '../js/lib/schedule.js';

const INCIDENT_KEYS = new Set(['version', 'scenario', 'expectedViolation', 'input', 'proposal']);
const SENSITIVE_RE = /\bsk-[a-zA-Z0-9]{10,}\b|PRIVATE_CANARY|SECRET_NOTE_CANARY/;

export const isIncidentCaptureEnabled = (env = process.env) => env.DAYBOOK_INCIDENT_CAPTURE !== '0';

const sanitizePursuits = (pursuits) => (pursuits ?? []).map((p, i) => ({
  id: p.scheduleType === 'recurring' ? `r${i + 1}` : `p${i + 1}`,
  ...(p.scheduleType ? { scheduleType: p.scheduleType } : {}),
  ...(p.cadence ? { cadence: p.cadence } : {}),
  ...(p.requiredDates ? { requiredDates: [...p.requiredDates] } : {}),
  ...(p.allowedDates ? { allowedDates: [...p.allowedDates] } : {}),
  ...(Number.isInteger(p.timesPerWeek) ? { timesPerWeek: p.timesPerWeek } : {}),
  ...(Number.isInteger(p.sessionMinutes) ? { sessionMinutes: p.sessionMinutes } : {}),
  ...(Number.isInteger(p.effortHours) ? { effortHours: p.effortHours } : {}),
  ...(p.deadline ? { deadline: p.deadline } : {}),
}));

const mapIds = (pursuits) => Object.fromEntries((pursuits ?? []).map((p, i) => [p.id, p.scheduleType === 'recurring' ? `r${i + 1}` : `p${i + 1}`]));

const sanitizeBlocks = (blocks, idMap) => (blocks ?? []).map((b) => ({
  pursuitId: idMap[b.pursuitId] ?? b.pursuitId, date: b.date, startMin: b.startMin, durationMin: b.durationMin,
}));

export const sanitizeScheduleIncident = (rawTrace, { enabled = true } = {}) => {
  if (!enabled) return null;
  const idMap = mapIds(rawTrace.input?.pursuits);
  const input = {
    start: rawTrace.input.start, days: rawTrace.input.days, dailyCapHours: rawTrace.input.dailyCapHours,
    availability: rawTrace.input.availability, pursuits: sanitizePursuits(rawTrace.input.pursuits),
  };
  return parseScheduleIncident({
    version: 1, scenario: rawTrace.scenario ?? 'recurrence-incident',
    expectedViolation: rawTrace.expectedViolation, input,
    proposal: { blocks: sanitizeBlocks(rawTrace.proposal?.blocks, idMap), unscheduled: [] },
  });
};

export const parseScheduleIncident = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('incident must be an object');
  for (const k of Object.keys(raw)) if (!INCIDENT_KEYS.has(k)) throw new Error(`unknown incident field: ${k}`);
  if (raw.version !== 1 || !/^[a-z0-9-]{2,64}$/.test(raw.scenario ?? '')) throw new Error('invalid incident header');
  if (typeof raw.expectedViolation !== 'string' || !raw.expectedViolation) throw new Error('missing expectedViolation');
  if (SENSITIVE_RE.test(JSON.stringify(raw))) throw new Error('sensitive payload detected in incident');
  return raw;
};

export const incidentFixtureId = (raw) => {
  const inc = parseScheduleIncident(raw);
  const hash = createHash('sha256').update(JSON.stringify(inc)).digest('hex').slice(0, 12);
  return `daybook-${inc.scenario}-${hash}`;
};

export const promoteDaybookIncident = (raw, outDir) => {
  const inc = parseScheduleIncident(raw);
  const abs = resolve(outDir);
  if (/(^|\/)(evals\/gold|gold\.lock)(\/|$)/i.test(abs.replaceAll('\\', '/'))) {
    throw new Error('incident fixture promotion cannot write into evals/gold');
  }
  const id = incidentFixtureId(inc);
  const filePath = join(abs, `${id}.json`);
  const existed = existsSync(filePath);
  if (!existed) {
    mkdirSync(abs, { recursive: true });
    writeFileSync(filePath, `${JSON.stringify({ id, incident: inc }, null, 2)}\n`, 'utf8');
  }
  return { id, path: filePath, created: !existed, deduplicated: existed };
};

export const replayDaybookIncident = (raw, validator = validateSchedule) => {
  const inc = parseScheduleIncident(raw);
  const codes = validator(inc.input, inc.proposal).map((v) => v.code);
  return { ok: codes.includes(inc.expectedViolation), codes };
};
