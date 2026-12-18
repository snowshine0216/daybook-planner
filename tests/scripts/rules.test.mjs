import { test } from 'node:test';
import assert from 'node:assert/strict';
import { functionSpans, checkFile, checkRoot, compareBaseline } from '../../scripts/rules.mjs';

const lines = (n, body = '  x();') => Array.from({ length: n }, () => body).join('\n');

test('functionSpans finds arrow and declared functions with their length', () => {
  const src = `const a = () => {\n${lines(3)}\n};\nfunction b(x) {\n  return x;\n}\n`;
  const spans = functionSpans(src);
  assert.deepEqual(spans.map((s) => [s.name, s.start, s.lines]), [['a', 1, 5], ['b', 6, 3]]);
});

test('functionSpans ignores braces inside strings and handles nesting', () => {
  const src = `export const outer = (y) => {\n  const s = '}{';\n  const inner = () => {\n    return \`\${y}\`;\n  };\n  return inner;\n};`;
  const spans = functionSpans(src);
  assert.deepEqual(spans.map((s) => [s.name, s.lines]), [['outer', 7], ['inner', 3]]);
});

test('max-function-lines flags functions over 20 lines', () => {
  const src = `const big = () => {\n${lines(20)}\n};`;
  const v = checkFile({ path: 'js/app/x.js', text: src });
  assert.deepEqual(v.map((x) => [x.rule, x.name]), [['max-function-lines', 'big']]);
});

test('max-module-lines flags modules over 200 lines', () => {
  const v = checkFile({ path: 'server/x.mjs', text: lines(201, '// c') });
  assert.deepEqual(v.map((x) => x.rule), ['max-module-lines']);
});

test('excuse comments are flagged', () => {
  const v = checkFile({ path: 'js/app/x.js', text: '// just in case\nconst a = 1;' });
  assert.deepEqual(v.map((x) => x.rule), ['excuse-comment']);
});

test('js/lib must stay pure: console, clock, random, DOM, network', () => {
  const src = 'console.log(1);\nconst t = Date.now();\nconst d = new Date();\nMath.random();\nfetch(u);\ndocument.body;';
  const rules = checkFile({ path: 'js/lib/x.js', text: src }).map((x) => x.rule);
  assert.deepEqual(rules, ['impure-lib', 'impure-lib', 'impure-lib', 'impure-lib', 'impure-lib', 'impure-lib']);
  assert.deepEqual(checkFile({ path: 'js/lib/y.js', text: 'const d = new Date(key);' }), []);
});

test('provider calls are only allowed inside the gateway', () => {
  const src = "await fetch('https://api.deepseek.com/chat/completions', { headers: { Authorization: k } });";
  assert.deepEqual(checkFile({ path: 'js/app/x.js', text: src }).map((x) => x.rule), ['provider-outside-gateway']);
  assert.deepEqual(checkFile({ path: 'server/providers.mjs', text: src }), []);
  assert.deepEqual(checkFile({ path: 'server/llm.mjs', text: src }), []);
});

test('prototype/ is throwaway and never checked', () => {
  assert.deepEqual(checkFile({ path: 'prototype/spike/run.mjs', text: `fetch('https://api.deepseek.com')\n${lines(300)}` }), []);
});

test('docs-placement: no specs or task lists at the repo root (correction C1)', () => {
  const v = checkRoot({ rootFiles: ['README.md', 'CLAUDE.md', 'SPEC.md', 'plan.md', 'package.json'], agents: '[CLAUDE.md](CLAUDE.md)' });
  assert.deepEqual(v.map((x) => [x.rule, x.file]), [['docs-placement', 'SPEC.md'], ['docs-placement', 'plan.md']]);
});

test('agents-pointer: AGENTS.md must point to CLAUDE.md and stay short (correction C2)', () => {
  assert.deepEqual(checkRoot({ rootFiles: [], agents: 'Use CLAUDE.md' }), []);
  assert.deepEqual(checkRoot({ rootFiles: [], agents: 'my own rules' }).map((x) => x.rule), ['agents-pointer']);
  assert.deepEqual(checkRoot({ rootFiles: [], agents: `CLAUDE.md\n${lines(20, 'rule')}` }).map((x) => x.rule), ['agents-pointer']);
});

test('compareBaseline: only new violations fail; fixed ones are reported as stale', () => {
  const v = [{ rule: 'max-function-lines', file: 'a.js', name: 'f' }, { rule: 'max-function-lines', file: 'a.js', name: 'g' }];
  const { fresh, stale } = compareBaseline(v, ['max-function-lines|a.js|f', 'max-module-lines|b.js|']);
  assert.deepEqual(fresh.map((x) => x.name), ['g']);
  assert.deepEqual(stale, ['max-module-lines|b.js|']);
});

test('tests/ may hold excuse-comment fixtures; size rules still apply', () => {
  assert.deepEqual(checkFile({ path: 'tests/x.test.mjs', text: '// just in case' }), []);
  assert.deepEqual(checkFile({ path: 'tests/x.test.mjs', text: lines(201, '// c') }).map((x) => x.rule), ['max-module-lines']);
});

test('line-rule names are the line text, so baseline keys survive line shifts', () => {
  const [a] = checkFile({ path: 'js/lib/x.js', text: 'const d = new Date();' });
  const [b] = checkFile({ path: 'js/lib/x.js', text: '\n\nconst d = new Date();' });
  assert.equal(a.name, b.name);
});

test('provider rule catches env-based URLs, header setters, key names, other hosts, .cjs and inline HTML (T0 grade D1)', () => {
  const bad = [
    'fetch(`${process.env.DASHSCOPE_BASE_URL}/chat`)',
    "headers.set('Authorization', k)",
    "const k = process.env.DEEPSEEK_API_KEY;",
    "fetch('https://api.openai.com/v1/chat')",
    "const h = { authorization: 'Bearer ' + k };",
  ];
  bad.forEach((line) => assert.deepEqual(checkFile({ path: 'js/app/x.js', text: line }).map((x) => x.rule), ['provider-outside-gateway'], line));
  assert.deepEqual(checkFile({ path: 'scripts/x.cjs', text: bad[0] }).map((x) => x.rule), ['provider-outside-gateway']);
  assert.deepEqual(checkFile({ path: 'index.html', text: `<script>${bad[1]}</script>` }).map((x) => x.rule), ['provider-outside-gateway']);
});

test('tests may not call real providers either; only the rules fixture file is exempt', () => {
  assert.deepEqual(checkFile({ path: 'tests/server/llm.test.mjs', text: "fetch('https://api.deepseek.com')" }).map((x) => x.rule), ['provider-outside-gateway']);
  assert.deepEqual(checkFile({ path: 'tests/server/llm.test.mjs', text: "assert.equal(req.headers.authorization, 'Bearer k')" }), []);
});

test('excuse rule also catches block-comment lines and "should not happen"', () => {
  assert.deepEqual(checkFile({ path: 'js/app/x.js', text: '/*\n * this should not happen\n */' }).map((x) => x.rule), ['excuse-comment']);
});

test('provider labels are fine; hosts and key names are not', () => {
  assert.deepEqual(checkFile({ path: 'js/lib/x.js', text: "const p = { provider: 'dashscope' };" }), []);
  assert.deepEqual(checkFile({ path: 'js/lib/x.js', text: "const u = 'https://dashscope.aliyuncs.com/v1';" }).map((x) => x.rule), ['provider-outside-gateway']);
});

test('AST rules catch indirect I/O and impure imports in js/lib while ignoring harmless strings (C06)', () => {
  const bad = [
    'const f = fetch;',
    'const d = globalThis.document;',
    "const g = globalThis['fetch'];",
    'const r = Math.random;',
    "import { x } from '../io/store.js';",
    "const mod = () => import('node:fs');",
  ];
  bad.forEach((src) => assert.deepEqual(checkFile({ path: 'js/lib/x.js', text: src }).map((x) => x.rule), ['impure-lib'], src));
  const harmless = "const note = 'never call fetch(), Date.now(), Math.random() or document.body here';";
  assert.deepEqual(checkFile({ path: 'js/lib/x.js', text: harmless }), []);
});

test('reflect-scoped-keep rejects bare data-keep and unkept checkboxes/radios in completion and Reflect views (C24/C25)', () => {
  const oldComp = '<textarea id="comp-acc" name="accomplished" data-keep></textarea>';
  const oldBox = '<input type="checkbox" name="remindTomorrow" value="1">';
  const oldRadio = '<input type="radio" name="outcome" value="tried">';
  assert.deepEqual(checkFile({ path: 'js/views/completion.js', text: oldComp }).map((x) => x.rule), ['reflect-scoped-keep']);
  assert.deepEqual(checkFile({ path: 'js/views/reflect-deep.js', text: oldBox }).map((x) => x.rule), ['reflect-scoped-keep']);
  assert.deepEqual(checkFile({ path: 'js/views/reflect-deep.js', text: oldRadio }).map((x) => x.rule), ['reflect-scoped-keep']);
  const fixed = '<textarea id="comp-acc" data-keep="comp:t1:acc"></textarea>\n<input type="checkbox" data-keep="day-1:deep:remind">';
  assert.deepEqual(checkFile({ path: 'js/views/reflect-deep.js', text: fixed }), []);
});

test('experiment-single-owner rejects direct createExperiment in js/app and ad-hoc experiment checks in Reflect views (C26)', () => {
  const oldAction = "const exp = createExperiment({ text: 'First', sourceDate: range.start }, ts);";
  const oldView = 'const remindOn = Boolean(review?.experiment && review.experiment.sourceDate === range.start);';
  assert.deepEqual(checkFile({ path: 'js/app/reflect-actions.js', text: oldAction }).map((x) => x.rule), ['experiment-single-owner']);
  assert.deepEqual(checkFile({ path: 'js/views/reflect-deep.js', text: oldView }).map((x) => x.rule), ['experiment-single-owner']);
  const okAction = "const exp = resolveExperiment(existing?.experiment, { sourceMode: 'deep', sourceDate: range.start, text, remindTomorrow }, ts);";
  assert.deepEqual(checkFile({ path: 'js/app/reflect-actions.js', text: okAction }), []);
});

test('AST rules catch provider aliases, concatenated endpoints and prototype imports (C06)', () => {
  const badProvider = [
    "const u = 'https://api.' + 'deepseek.com/v1';",
    "const k = process.env['DEEPSEEK' + '_API_KEY'];",
    "headers['Authorization'] = token;",
  ];
  badProvider.forEach((src) => assert.deepEqual(checkFile({ path: 'js/app/x.js', text: src }).map((x) => x.rule), ['provider-outside-gateway'], src));
  assert.deepEqual(checkFile({ path: 'js/app/x.js', text: "import x from '../prototype/spike/a.js';" }).map((x) => x.rule), ['prototype-import']);
  assert.deepEqual(checkFile({ path: 'js/app/x.js', text: "const load = () => import('./prototype/ui/a.js');" }).map((x) => x.rule), ['prototype-import']);
  assert.deepEqual(checkFile({ path: 'js/app/x.js', text: "const doc = 'prototype/ holds throwaway mocks';" }), []);
});
