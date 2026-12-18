// Structural privacy boundary: no free text survives, including in nested maps and identifiers.
import { validDate } from '../js/lib/dates-check.js';
const fail = (message) => { throw new Error(message); };
export const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
export const scalar = (test) => (v) => test(v) ? v : fail('invalid incident value');
export const number = scalar((v) => typeof v === 'number' && Number.isFinite(v));
export const date = scalar(validDate);
const id = scalar((v) => typeof v === 'string' && /^(p|r|u)[1-9]\d*$/.test(v));
const oneOf = (...values) => scalar((v) => values.includes(v));
export const list = (read) => (v, strict) => Array.isArray(v) ? v.map((x) => read(x, strict)) : fail('invalid incident list');
export const fields = (schema, required = []) => (v, strict) => {
  if (!object(v)) return fail('invalid incident object');
  if (strict && Object.keys(v).some((k) => !Object.hasOwn(schema, k))) return fail('unknown incident field');
  if (required.some((k) => !Object.hasOwn(v, k))) return fail('missing incident field');
  const present = ([k]) => Object.hasOwn(v, k) && (strict || v[k] !== undefined || required.includes(k));
  return Object.fromEntries(Object.entries(schema).filter(present).map(([k, read]) => [k, read(v[k], strict)]));
};
const keyed = (keyOk, read) => (v, strict) => {
  if (!object(v) || Object.keys(v).some((k) => !keyOk(k))) return fail('invalid incident map key');
  return Object.fromEntries(Object.entries(v).map(([k,x]) => [k,read(x,strict)]));
};
const clock = scalar((v) => typeof v === 'number' && Number.isFinite(v) || typeof v === 'string' && /^(?:[01]\d|2[0-4]):[0-5]\d$/.test(v));
const window = (v) => Array.isArray(v) && v.length === 2 ? v.map(clock) : fail('invalid window');
const windows = list(window);
const byDay = keyed((k) => /^[0-6]$/.test(k), windows);
const dateMap = (read) => keyed(validDate, read);
const range = fields({from:date,to:date,byDay}, ['from','to','byDay']);
const availability = fields({weekday:windows,weekend:windows,byDay,ranges:list(range)});
const timing = {date,slot:number,hours:number,startMin:number,durationMin:number,start:clock,minutes:number};
const block = fields({pursuitId:id,...timing}, ['pursuitId','date']);
const pursuit = fields({id, scheduleType:oneOf('recurring','one_off'),cadence:oneOf('daily','weekdays','days','weekly'),timesPerWeek:number,allowedDates:list(date),requiredDates:list(date),sessionMinutes:number,effortHours:number,effortMinutes:number,deadline:date,minSession:number,maxSession:number,minSessionMinutes:number,maxSessionMinutes:number,after:id}, ['id']);
export const readInput = fields({start:date,days:number,dailyCapHours:number,availability,ranges:list(range),overrides:dateMap(windows),busy:list(fields(timing,['date'])),pins:list(block),planned:dateMap(number),pursuits:list(pursuit)}, ['start','days','dailyCapHours','pursuits']);
export const readProposal = fields({blocks:list(block),unscheduled:list(fields({pursuitId:id,hours:number,minutes:number},['pursuitId']))}, ['blocks']);
export const VIOLATIONS = ['shape','input','unknown_pursuit','horizon','outside_availability','overlap','daily_cap','deadline','session_length','prerequisite','recurring_date','recurring_duplicate','overscheduled','effort_unaccounted','pin_moved','gave_up'];
export const readIncident = fields({version:oneOf(1),scenario:oneOf('recurrence-incident','recurrence-duplicate','schedule-incident'),expectedViolation:oneOf(...VIOLATIONS),input:readInput,proposal:readProposal}, ['version','scenario','expectedViolation','input','proposal']);
