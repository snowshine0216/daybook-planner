// Eval report (pure, T10): results.json → report.md. Numbers only from rows (graders) and traces (cost, tokens, time).
import { RUBRIC } from '../judge.mjs';

const pct = (x) => (x === null || x === undefined ? '–' : `${Math.round(x * 100)}%`);
const secs = (ms) => (Number.isFinite(ms) ? (ms / 1000).toFixed(1) : '–');
const yuan = (x, d = 4) => (Number.isFinite(x) ? `¥${x.toFixed(d)}` : 'unknown');
const row = (cells) => `| ${cells.join(' | ')} |`;

const header = (m) => [
  `# Eval report ${m.date}`, '',
  `Commit \`${m.commit}\`${m.dirty ? ' (uncommitted changes)' : ''} · gold lock: ${m.gold} · models: ${m.models.join(', ')} · repeats: ${m.repeats}`,
  `Runs: ${m.ran} of ${m.planned}${m.stopped ? ` (stopped at the ¥${m.maxCny} spend cap)` : ''} · spent ${yuan(m.spentCny, 2)} (from traces, incl. judge) · wall time ${secs(m.wallMs)} s`, ''];

const COLS = ['Suite', 'Model', 'Runs', 'Raw pass', 'Final pass', 'Fallback', 'Infeasible honest', 'JSON valid', 'Call errors', 'p50 s', 'p95 s', 'Tokens/run', '¥/run', '¥ suite', 'Stable'];
const results = (metrics) => ['## Results per suite × model', '',
  'Raw = the first answer passes the grader; final = after the app\'s repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.', '',
  row(COLS), row(COLS.map(() => '---')),
  ...metrics.map((x) => row([x.suite, x.model, x.runs, pct(x.rawPass), pct(x.finalPass), pct(x.fallbackRate), pct(x.infeasibleHonest), pct(x.jsonValid), pct(x.callErrors),
    secs(x.p50Ms), secs(x.p95Ms), x.tokensPerRun, yuan(x.costPerRun), yuan(x.costSuite, 3), pct(x.stable)])), ''];

const problems = (top) => ['## Most common problems (failed runs)', '',
  ...top.map((t) => `- **${t.suite} · ${t.model}**: ${t.top.length ? t.top.map(([p, n]) => `${p} ×${n}`).join(', ') : 'none'}`), ''];

const judge = (summary) => {
  if (!summary.length) return ['## Judge', '', 'Not run.', ''];
  return ['## Judge (the other model; secondary to the graders)', '', ...Object.keys(RUBRIC).flatMap((suite) => {
    const rs = summary.filter((s) => s.suite === suite);
    const keys = Object.keys(RUBRIC[suite]);
    return rs.length ? [`**${suite}**`, '', row(['Model', 'Judge', 'n', ...keys]), row(['---', '---', '---', ...keys.map(() => '---')]),
      ...rs.map((s) => row([s.model, s.judge ?? '–', s.n, ...keys.map((k) => (s.means[k] === null ? '–' : s.means[k].toFixed(1)))])), ''] : [];
  })];
};

const calibration = (a) => ['## Judge vs Snow (calibration)', '',
  a.labelled ? `${a.labelled} of ${a.total} cases labelled: ${pct(a.within1)} of ${a.pairs} scores within 1 point, ${pct(a.exact)} exact.`
    : `${a.total} cases in \`evals/calibration/\`, none labelled yet. Fill \`human.scores\` (1-5 per criterion) in each file, then \`npm run eval -- --report-only <results dir>\`.`, ''];

const notes = ['## Notes', '',
  '- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).',
  '- Every eval call is in the trace store under `job: eval.*`; each run\'s traceId is in `results.json`.', ''];

export const reportOf = ({ meta, metrics, top, judged, calib }) =>
  [...header(meta), ...results(metrics), ...problems(top), ...judge(judged), ...calibration(calib), ...notes].join('\n');
