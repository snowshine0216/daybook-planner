// "Summarize and suggest": streams Claude's read of the current review period.
import { buildCoachPrompt } from '../lib/coach.js';
import { formatRange } from '../lib/format.js';
import { reviewModel } from './render.js';

const periodItems = (items, range) => items.filter((i) =>
  (i.date && i.date >= range.start && i.date <= range.end)
  || (i.defers ?? []).some((d) => d.fromDate && d.fromDate >= range.start && d.fromDate <= range.end));

export const createAi = ({ getState, setState, sample }) => {
  let controller = null;

  const run = async () => {
    const s = getState();
    const m = reviewModel(s);
    const rangeId = m.range.id;
    const prompt = buildCoachPrompt({
      label: formatRange(m.range), stats: m.stats, items: periodItems(s.items, m.range), notes: m.notes, review: m.review,
    });
    controller?.abort();
    const ctrl = new AbortController();
    controller = ctrl;
    let latest = '';
    setState({ ai: { rangeId, status: 'thinking', text: '' } });
    try {
      const res = await sample(prompt, {
        signal: ctrl.signal,
        onText: ({ text }) => {
          latest = text;
          const out = document.getElementById('ai-out');
          if (out) out.textContent = text;
        },
      });
      setState({ ai: { rangeId, status: 'done', text: res.text } });
    } catch (e) {
      if (ctrl.signal.aborted) { setState({ ai: { rangeId, status: latest ? 'done' : 'idle', text: latest } }); return; }
      if (e?.code === 'not_granted') { setState({ aiAvailable: false, ai: null }); return; }
      const text = e?.code === 'rate_limited' ? 'Claude is busy right now. Try again in a minute.' : 'Could not get a summary right now. Try again later.';
      setState({ ai: { rangeId, status: 'error', text } });
    }
  };

  const stop = () => controller?.abort();
  return { run, stop };
};
