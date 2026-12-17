// "Summarize and suggest": streams Claude's read of the current review period.
import { buildCoachPrompt } from '../lib/coach.js';
import { formatRange } from '../lib/format.js';
import { reviewModel } from './render.js';

const periodItems = (items, range) => items.filter((i) =>
  (i.date && i.date >= range.start && i.date <= range.end)
  || (i.defers ?? []).some((d) => d.fromDate && d.fromDate >= range.start && d.fromDate <= range.end));

const promptFor = (s) => {
  const m = reviewModel(s);
  return {
    rangeId: m.range.id,
    prompt: buildCoachPrompt({ label: formatRange(m.range), stats: m.stats, items: periodItems(s.items, m.range), notes: [], review: m.review }),
  };
};

const handleAiError = (e, { ctrl, rangeId, latest, setState }) => {
  if (ctrl.signal.aborted) { setState({ ai: { rangeId, status: latest ? 'done' : 'idle', text: latest } }); return; }
  if (e?.code === 'not_granted') { setState({ aiAvailable: false, ai: null }); return; }
  const text = e?.code === 'rate_limited' ? 'Claude is busy right now. Try again in a minute.' : 'Could not get a summary right now. Try again later.';
  setState({ ai: { rangeId, status: 'error', text } });
};

const streamSummary = async ({ rangeId, prompt, ctrl, sample, setState }) => {
  let latest = '';
  setState({ ai: { rangeId, status: 'thinking', text: '' } });
  try {
    const res = await sample(prompt, {
      signal: ctrl.signal,
      onText: ({ text }) => { latest = text; const out = document.getElementById('ai-out'); if (out) out.textContent = text; },
    });
    setState({ ai: { rangeId, status: 'done', text: res.text } });
  } catch (e) { handleAiError(e, { ctrl, rangeId, latest, setState }); }
};

export const createAi = ({ getState, setState, sample }) => {
  let controller = null;
  const run = () => {
    const { rangeId, prompt } = promptFor(getState());
    controller?.abort();
    controller = new AbortController();
    return streamSummary({ rangeId, prompt, ctrl: controller, sample, setState });
  };
  return { run, stop: () => controller?.abort() };
};
