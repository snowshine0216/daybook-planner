// Only use recognized defaults, even when a settings file was edited by hand.
import { MODELS } from './models.js';
import { KINDS } from './briefs.js';
import { DAY_HOURS } from './model.js';

const JOBS = ['intake', 'plan', 'roadmap', 'coach', 'brief'];
const supported = (value) => MODELS.some(([id]) => id === value);
const record = (settings, id) => settings.find((d) => d.id === id);

export const displayHoursOf = (settings) => {
  const d = record(settings ?? [], 'display') ?? {};
  const from = Number.isInteger(d.dayStartHour) && d.dayStartHour >= 0 && d.dayStartHour <= 23 ? d.dayStartHour : DAY_HOURS.from;
  const to = Number.isInteger(d.dayEndHour) && d.dayEndHour >= 1 && d.dayEndHour <= 24 ? d.dayEndHour : DAY_HOURS.to;
  return from < to ? { from, to } : { ...DAY_HOURS };
};

export const settingsPatch = (settings) => {
  const models = record(settings, 'models') ?? {};
  const defaults = JOBS.map((k) => [`${k}Model`, supported(models[k]) ? models[k] : 'deepseek-flash']);
  return {
    ...Object.fromEntries(defaults),
    notesOptIn: record(settings, 'privacy')?.notesOptIn === true,
    displayHours: displayHoursOf(settings),
  };
};

const changeDisplay = (settings, key, value) => {
  const n = Number(value);
  if (!Number.isInteger(n)) return null;
  const cur = displayHoursOf(settings);
  const next = { dayStartHour: key === 'dayStartHour' ? n : cur.from, dayEndHour: key === 'dayEndHour' ? n : cur.to };
  if (next.dayStartHour < 0 || next.dayEndHour > 24 || next.dayStartHour >= next.dayEndHour) return null;
  return { ...record(settings, 'display'), id: 'display', ...next };
};

const group = (key, value) => {
  if (JOBS.includes(key) && supported(value)) return 'models';
  if (typeof value !== 'boolean') return null;
  if (KINDS.includes(key)) return 'proactive';
  return key === 'notesOptIn' ? 'privacy' : null;
};

export const changeSetting = (settings, key, value) => {
  if (key === 'dayStartHour' || key === 'dayEndHour') return changeDisplay(settings, key, value);
  const id = group(key, value);
  return id ? { ...record(settings, id), id, [key]: value } : null;
};
