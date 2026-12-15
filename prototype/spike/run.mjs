// Throwaway spike runner: does raw LLM placement satisfy hard constraints?
// Usage: node prototype/spike/run.mjs [repeats]   (reads DASHSCOPE_API_KEY, DEEPSEEK_API_KEY from env)
import { writeFileSync } from 'node:fs';
import { CASES } from './cases.mjs';
import { gradeSchedule } from './checks.mjs';

const MODELS = [
  { name: 'qwen3.8-flash', url: `${process.env.DASHSCOPE_BASE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'}/chat/completions`, key: process.env.DASHSCOPE_API_KEY },
  { name: 'deepseek-flash', url: 'https://api.deepseek.com/chat/completions', key: process.env.DEEPSEEK_API_KEY },
];

const SYSTEM = `You are a scheduling assistant. Place study/work blocks for the user's pursuits into their free time.
Rules (hard):
- Time is in whole hours. A block {date, slot, hours} occupies hours slot..slot+hours-1.
- availability windows are [startHour, endHour) end-exclusive; weekday = Mon-Fri, weekend = Sat-Sun. Every hour of a block must be inside a window.
- Never overlap "busy" events or other blocks.
- Total block hours per date <= dailyCapHours.
- Each block's hours must be between the pursuit's minSession and maxSession.
- Blocks for a pursuit must be on or before its deadline (inclusive) and within [start, start+days-1].
- Schedule exactly effortHours per pursuit. If impossible, schedule what fits and list the shortfall in "unscheduled".
Return JSON only: {"blocks":[{"pursuitId":"p1","date":"YYYY-MM-DD","slot":19,"hours":1,"title":"..."}],"unscheduled":[{"pursuitId":"p1","hours":3,"reason":"..."}],"notes":"one sentence"}`;

const call = async (model, input) => {
  const t0 = Date.now();
  const res = await fetch(model.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${model.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model.name,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: JSON.stringify(input) }],
      response_format: { type: 'json_object' },
      max_tokens: 8000,
    }),
  });
  const json = await res.json();
  const ms = Date.now() - t0;
  if (!res.ok) return { ms, error: JSON.stringify(json).slice(0, 300) };
  const text = json.choices?.[0]?.message?.content ?? '';
  try { return { ms, out: JSON.parse(text), usage: json.usage }; } catch { return { ms, error: `bad json: ${text.slice(0, 200)}`, usage: json.usage }; }
};

const repeats = Number(process.argv[2] ?? 2);
const jobs = MODELS.flatMap((m) => CASES.flatMap((c) => Array.from({ length: repeats }, (_, r) => ({ m, c, r }))));
const results = await Promise.all(jobs.map(async ({ m, c, r }) => {
  const res = await call(m, c.input);
  const grade = res.error ? { pass: false, violations: [res.error] } : gradeSchedule(c.input, c.feasible, res.out);
  return { model: m.name, case: c.id, repeat: r, ms: res.ms, tokens: res.usage?.total_tokens ?? null, ...grade, out: res.out ?? null };
}));

writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(results, null, 2));
for (const m of MODELS) {
  const mine = results.filter((x) => x.model === m.name);
  const passN = mine.filter((x) => x.pass).length;
  const ms = mine.map((x) => x.ms).sort((a, b) => a - b);
  console.log(`\n## ${m.name}: ${passN}/${mine.length} pass, median ${ms[Math.floor(ms.length / 2)]}ms`);
  mine.forEach((x) => console.log(`  ${x.pass ? 'PASS' : 'FAIL'} ${x.case} #${x.repeat} ${x.ms}ms ${x.tokens}tok ${x.violations.slice(0, 3).join('; ')}`));
}
