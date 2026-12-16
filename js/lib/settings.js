// Only use recognized defaults, even when a settings file was edited by hand.
import { MODELS } from './models.js';
import { KINDS } from './briefs.js';

const JOBS = ['intake', 'plan', 'roadmap', 'coach', 'brief'];
const supported = (value) => MODELS.some(([id]) => id === value);
const record = (settings, id) => settings.find((d) => d.id === id);

export const settingsPatch = (settings) => {
  const models = record(settings, 'models') ?? {};
  const defaults = JOBS.map((k) => [`${k}Model`, supported(models[k]) ? models[k] : 'deepseek-flash']);
  return { ...Object.fromEntries(defaults), notesOptIn: record(settings, 'privacy')?.notesOptIn === true };
};

const group = (key, value) => {
  if (JOBS.includes(key) && supported(value)) return 'models';
  if (typeof value !== 'boolean') return null;
  if (KINDS.includes(key)) return 'proactive';
  return key === 'notesOptIn' ? 'privacy' : null;
};

export const changeSetting = (settings, key, value) => {
  const id = group(key, value);
  return id ? { ...record(settings, id), id, [key]: value } : null;
};
