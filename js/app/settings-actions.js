import { changeSetting } from '../lib/settings.js';
import { stampOf } from '../lib/briefs.js';

const ready = (s) => s.store.kind === 'server' && s.loaded.includes('settings') && !s.settingsBusy;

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
  return { load, change: change(deps), wipe: wipe(deps, load) };
};
