// Builds the prompt Claude receives for "Summarize & suggest". Pure.
const clip = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, n)}…` : String(s ?? ''));

const taskRow = (i) => ({
  title: clip(i.title, 140),
  date: i.date,
  hour: i.slot,
  hours: Number.isInteger(i.slot) ? i.hours ?? 1 : undefined,
  category: i.category,
  status: i.status,
  deferrals: (i.defers ?? []).map((d) => ({ from: d.fromDate, to: d.toDate, reason: clip(d.reason, 120) })),
});

export const buildCoachPrompt = ({ label, stats, items, notes, review }) => {
  const data = {
    period: label,
    planned: stats.planned,
    done: stats.done,
    completion: `${Math.round(stats.rate * 100)}%`,
    movedOutOfPeriod: stats.movedOut,
    deferReasons: stats.reasons,
    tasks: items.slice(0, 80).map(taskRow),
    thoughts: notes.slice(0, 40).map((n) => ({ date: n.date, mood: n.mood, text: clip(n.text, 400) })),
    reflection: review ? { wins: review.wins, blockers: review.blockers, focus: review.focus } : null,
  };
  return [
    `You are a warm but direct self-improvement coach. Review this person's planner for ${label}.`,
    'Reply in plain text (no markdown symbols), under 220 words, in the language the person mostly writes in.',
    'Use three short sections with these exact headings on their own lines: Summary, Patterns, Suggestions.',
    'Summary: what got done and what slipped, with numbers. Patterns: recurring defer reasons, timing, energy or mood links.',
    'Suggestions: three small, concrete actions for the next period that name their actual tasks. Never invent facts.',
    '',
    'DATA (JSON):',
    JSON.stringify(data),
  ].join('\n');
};
