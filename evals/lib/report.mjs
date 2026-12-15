// Eval report (pure, T10): results.json → report.md. Numbers only from rows (graders) and traces (cost, tokens, time).
import { RUBRIC } from '../judge.mjs';

const pct = (x) => (x === null || x === undefined ? '–' : `${Math.round(x * 100)}%`);
const secs = (ms) => (Number.isFinite(ms) ? (ms / 1000).toFixed(1) : '–');
const yuan = (x, d = 4) => (Number.isFinite(x) ? `¥${x.toFixed(d)}` : 'unknown');
const row = (cells) => `| ${cells.join(' | ')} |`;

const spendNote = (judged, unknown) => `from traces${judged ? ', incl. judge' : ''}${unknown ? `; a lower bound: ${unknown} runs had a call that never answered` : ''}`;
const header = (m, judged, unknown) => [
  `# Eval report ${m.date}`, '',
  `Commit \`${m.commit}\`${m.dirty ? ' (uncommitted changes)' : ''} · gold lock: ${m.gold}${m.graders ? ` · grader code: ${m.graders}` : ''} · models: ${m.models.join(', ')} · repeats: ${m.repeats}`,
  `Runs: ${m.ran} of ${m.planned}${m.stopped ? ` (stopped at the ¥${m.maxCny} spend cap)` : ''} · spent ${yuan(m.spentCny, 2)} (${spendNote(judged, unknown)}) · wall time ${secs(m.wallMs)} s`,
  ...(m.renderedBy && m.renderedBy !== m.commit ? [`Rendered by \`${m.renderedBy}\` from that run's results (later report code, same rows).`] : []), ''];

const COLS = ['Suite', 'Model', 'Runs', 'Raw pass', 'Final pass', 'Fallback', 'Infeasible honest', 'JSON valid', 'Call errors', 'p50 s', 'p95 s', 'Tokens/run', '¥/answered run', '¥ suite', 'Stable', 'Cost unknown'];
const results = (metrics) => ['## Results per suite × model', '',
  'Tokens and ¥/answered run count only runs where every call answered; cost unknown = runs with a timed-out or unpriced call (no usage, possibly billed). Raw = the first answer passes the grader; final = after the app\'s repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.', '',
  row(COLS), row(COLS.map(() => '---')),
  ...metrics.map((x) => row([x.suite, x.model, x.runs, pct(x.rawPass), pct(x.finalPass), pct(x.fallbackRate), pct(x.infeasibleHonest), pct(x.jsonValid), pct(x.callErrors),
    secs(x.p50Ms), secs(x.p95Ms), x.tokensPerRun, yuan(x.costPerRun), yuan(x.costSuite, 3), pct(x.stable), x.costUnknown ?? 0])), ''];

const problems = (top) => ['## Most common problems (failed runs)', '',
  ...top.map((t) => `- **${t.suite} · ${t.model}**: ${t.top.length ? t.top.map(([p, n]) => `${p} ×${n}`).join(', ') : 'none'}`), ''];

const judge = (summary) => {
  if (!summary.length) return ['## Judge', '', 'Not run.', ''];
  return ['## Judge (the other model; secondary to the graders)', '', 'Only first-repeat runs that passed the graders are judged, so high means are partly selection.', '', ...Object.keys(RUBRIC).flatMap((suite) => {
    const rs = summary.filter((s) => s.suite === suite);
    const keys = Object.keys(RUBRIC[suite]);
    return rs.length ? [`**${suite}**`, '', row(['Model', 'Judge', 'n', ...keys]), row(['---', '---', '---', ...keys.map(() => '---')]),
      ...rs.map((s) => row([s.model, s.judge ?? '–', s.n, ...keys.map((k) => (s.means[k] === null ? '–' : s.means[k].toFixed(1)))])), ''] : [];
  })];
};

const calibration = (a) => ['## Judge vs Snow (calibration)', '',
  a.labelled ? `${a.labelled} of ${a.total} cases labelled: ${pct(a.within1)} of ${a.pairs} scores within 1 point, ${pct(a.exact)} exact.`
    : `${a.total} cases in \`evals/calibration/\`, none labelled yet. Fill \`human.scores\` (1-5 per criterion) in each file, then \`npm run eval -- --report-only <results dir>\`.`, ''];

const bandLines = (bands = []) => bands.map((b) => `- ${b.model}: ${Object.entries(b.counts).map(([k, n]) => `${n} runs at ${k}`).join(', ')}; its peak rates are ${b.ratio}× offpeak, so compare costs at the band you will use.`);
const notes = (bands) => ['## Notes', '', ...bandLines(bands),
  '- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).',
  '- Every eval call is in the trace store under `job: eval.*`; each run\'s traceId is in `results.json`.', ''];

export const reportOf = ({ meta, metrics, top, judged, calib, bands }) =>
  [...header(meta, judged.length > 0, metrics.reduce((a, x) => a + (x.costUnknown ?? 0), 0)), ...results(metrics), ...problems(top), ...judge(judged), ...calibration(calib), ...notes(bands)].join('\n');
