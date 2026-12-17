import { changeSetting } from '../lib/settings.js';
import { stampOf } from '../lib/briefs.js';
import { availabilityOf, parseWindowsText, saveFreeScope, removeFreeRange, CAP_ID } from '../lib/free-time.js';
import { DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { startOfWeek, addDays } from '../lib/dates.js';

const ready = (s) => s.store.kind === 'server' && s.loaded.includes('settings') && !s.settingsBusy;
const DAY_NAMES = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };

const change = (deps) => async (key, value) => {
  const s = deps.getState();
  if (!ready(s)) return;
  const doc = changeSetting(s.settings, key, value);
  if (!doc) return;
  const stamp = stampOf(s.settings.find((d) => d.id === doc.id));
  deps.setState({ settingsBusy: true });
  try {
    const ok = await deps.putIf('settings', { ...doc, rev: deps.makeId('rev') }, stamp);
    deps.toast(ok ? 'Setting saved.' : 'Setting was not saved. Check the current value and try again.');
  } finally { deps.setState({ settingsBusy: false }); }
};

const parseDays = (byDayText) => {
  const byDay = {};
  for (const [d, text] of Object.entries(byDayText)) {
    const r = parseWindowsText(text);
    if (!r.ok) return { ok: false, error: `${DAY_NAMES[d]}: ${r.error}` };
    byDay[d] = r.windows;
  }
  return { ok: true, byDay };
};

const saveDisplay = async (deps, s, from, to) => {
  if (!(Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to <= 24 && from < to)) return false;
  const prev = s.settings.find((d) => d.id === 'display');
  const ok = await deps.putIf('settings', { ...prev, id: 'display', dayStartHour: from, dayEndHour: to, rev: deps.makeId('rev') }, stampOf(prev));
  if (ok) deps.setState({ displayHours: { from, to } });
  return ok;
};

const scopeBounds = (s, payload) => {
  if (payload.scope === 'week') { const m = startOfWeek(s.today); return { from: m, to: addDays(m, 6), label: `Week of ${m}` }; }
  return { from: payload.from, to: payload.to, label: payload.label };
};

const validBounds = (scope, b) => scope === 'default' || Boolean(b.from && b.to && b.from <= b.to);

const saveFreeTime = (deps) => async (payload) => {
  const s = deps.getState();
  const parsed = parseDays(payload.byDayText);
  if (!parsed.ok) { deps.toast(parsed.error); return false; }
  const bounds = scopeBounds(s, payload);
  if (!validBounds(payload.scope, bounds)) { deps.toast('Choose a valid From and To date for this free-time span.'); return false; }
  const free = availabilityOf(s.availability, DEFAULT_TEMPLATE);
  const id = payload.scope === 'range' && payload.rangeId ? payload.rangeId : deps.makeId('range');
  const record = { ...saveFreeScope(free, { scope: payload.scope, byDay: parsed.byDay, ...bounds, id }), updatedAt: deps.now() };
  if (!(await deps.put('availability', record))) return false;
  const cap = Math.min(12, Math.max(1, Math.floor(Number(payload.cap)) || s.planCap || 3));
  await deps.put('availability', { id: CAP_ID, hours: cap });
  deps.setState({ planCap: cap, freeEditorOpen: false, editingFreeRange: null });
  if (payload.dayStartHour !== undefined) await saveDisplay(deps, deps.getState(), Number(payload.dayStartHour), Number(payload.dayEndHour));
  deps.toast('Free time and schedule display saved.');
  return true;
};

const deleteFreeRange = (deps) => async (id) => {
  const s = deps.getState();
  const record = { ...removeFreeRange(availabilityOf(s.availability, DEFAULT_TEMPLATE), id), updatedAt: deps.now() };
  if (await deps.put('availability', record)) {
    if (s.editingFreeRange === id) deps.setState({ editingFreeRange: null });
    deps.toast('Date range removed.');
  }
};

const confirmed = (kind, token) => (kind === 'data' && token === 'DELETE') || (kind === 'traces' && token === 'DELETE TRACES');

const wipe = (deps, load) => async (kind, token) => {
  if (!ready(deps.getState()) || !confirmed(kind, token)) return;
  deps.setState({ settingsBusy: true });
  try {
    await deps.api.wipe(kind, token);
    if (kind === 'data') return deps.reload();
    deps.setState({ traces: [], traceOpen: null });
    deps.toast('Traces deleted.');
    await load();
  } catch { deps.toast('Could not confirm deletion. Reload to check your data.'); }
  finally { deps.setState({ settingsBusy: false }); }
};

export const createSettingsActions = (deps) => {
  const load = async () => {
    deps.setState({ settingsInfo: null });
    const settingsInfo = await deps.api.status().catch(() => ({ error: 'Could not load server details.' }));
    deps.setState({ settingsInfo });
  };
  return { load, change: change(deps), saveFreeTime: saveFreeTime(deps), deleteFreeRange: deleteFreeRange(deps), wipe: wipe(deps, load) };
};
