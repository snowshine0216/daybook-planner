// Pure repo rules (Rule 5: every correction becomes a deterministic check). I/O lives in check-rules.mjs.
import { checkAst } from './rules-ast.mjs';

const MAX_MODULE_LINES = 200;
const MAX_FUNCTION_LINES = 20;
const GATEWAY_FILES = new Set(['server/llm.mjs', 'server/providers.mjs']);
const ROOT_DOCS = new Set(['README.md', 'CLAUDE.md', 'AGENTS.md', 'FACTS.md', 'HANDOFF.md', 'CHANGELOG.md']);
const FN_START = /(?:(?:const|let)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^()]*\)|[\w$]+)\s*=>\s*\{)|(?:function\s*([\w$]*)\s*\([^()]*\)\s*\{)|(?:([\w$]+)\s*:\s*(?:async\s*)?(?:\([^()]*\)|[\w$]+)\s*=>\s*\{)|(?:(?:\([^()]*\)|[\w$]+)\s*=>\s*\{)/g;

const lineAt = (text, index) => text.slice(0, index).split('\n').length;

export const functionSpans = (text) => [...text.matchAll(FN_START)].map((m) => {
  const open = m.index + m[0].length - 1;
  const close = scanClose(text, open);
  const start = lineAt(text, m.index);
  const end = close < 0 ? start : lineAt(text, close);
  return { name: m[1] || m[2] || m[3] || `anonymous@${start}`, start, end, lines: end - start + 1 };
});

// Index of the brace closing the one at `open`. Skips quoted strings; template `${}` pairs balance out.
const scanClose = (text, open) => {
  let depth = 0;
  let quote = null;
  for (let i = open; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"') quote = c;
    else if (c === '{') depth += 1;
    else if (c === '}') { depth -= 1; if (depth === 0) return i; }
  }
  return -1;
};

const v = (rule, file, line, name, detail) => ({ rule, file, line, name, detail });
const RULE_SOURCES = new Set(['scripts/rules.mjs', 'scripts/rules-ast.mjs', 'tests/scripts/rules.test.mjs']);
const isScript = (path) => /\.(m?js|cjs)$/.test(path);
const isCode = (path) => (isScript(path) || path.endsWith('.html')) && !path.startsWith('prototype/') && !path.startsWith('node_modules/');

const sizeRules = (path, text) => [
  ...(text.split('\n').length > MAX_MODULE_LINES ? [v('max-module-lines', path, 1, '', `${text.split('\n').length} lines > ${MAX_MODULE_LINES}`)] : []),
  ...functionSpans(text).filter((s) => s.lines > MAX_FUNCTION_LINES)
    .map((s) => v('max-function-lines', path, s.start, s.name, `${s.lines} lines > ${MAX_FUNCTION_LINES}`)),
];

const LINE_RULES = [
  { rule: 'excuse-comment', when: (p) => !p.startsWith('tests/'), re: /(\/\/|\/\*|^\s*\*).*\b(should (never|not) happen|just in case|defensive(ly)?)\b/i },
  {
    rule: 'reflect-scoped-keep',
    when: (p) => p === 'js/views/completion.js' || /^js\/views\/reflect-.*\.js$/.test(p),
    re: /\bdata-keep(?![=])|<input\b[^>]*type=\x22(?:checkbox|radio)\x22(?![^>]*data-keep=\x22)/,
    hint: 'use entity-scoped data-keep="scope:entity:field" (js/io/preserve.js & js/lib/drafts.js)',
  },
  {
    rule: 'experiment-single-owner',
    when: (p) => p.startsWith('js/app/') || /^js\/views\/reflect-.*\.js$/.test(p),
    re: /\bcreateExperiment\s*\(|\.experiment\.sourceDate\s*===/,
    hint: 'use resolveExperiment() / experimentOwnedBy() from js/lib/practice.js',
  },
];

const lineRules = (path, text, record = () => {}) => {
  const active = LINE_RULES.filter((r) => r.when(path));
  active.forEach((r) => record(r.rule));
  return text.split('\n').flatMap((line, i) => active
    .filter((r) => r.re.test(line))
    .map((r) => v(r.rule, path, i + 1, line.trim().slice(0, 80), r.hint ?? line.trim().slice(0, 120))));
};

const dedupe = (vs) => vs.filter((x, i) => vs.findIndex((y) => y.rule === x.rule && y.line === x.line) === i);

export const checkFile = ({ path, text, record = () => {} }) => (isCode(path)
  ? dedupe([
    ...(isScript(path) ? sizeRules(path, text) : []),
    ...lineRules(path, text, record),
    ...checkAst({
      path, text,
      checkImpure: path.startsWith('js/lib/'),
      checkProvider: !GATEWAY_FILES.has(path) && !RULE_SOURCES.has(path),
      checkAuth: !GATEWAY_FILES.has(path) && !RULE_SOURCES.has(path) && !path.startsWith('tests/'),
    }),
  ]) : []);

export const checkRoot = ({ rootFiles, agents, record = () => {} }) => {
  const issues = [
  ...rootFiles.filter((f) => f.endsWith('.md') && !ROOT_DOCS.has(f))
    .map((f) => v('docs-placement', f, 1, '', 'specs go in docs/, task lists in tasks/ (CLAUDE.md § Folder structure)')),
  ...(agents !== null && (!agents.includes('CLAUDE.md') || agents.split('\n').length > 15)
    ? [v('agents-pointer', 'AGENTS.md', 1, '', 'AGENTS.md must only point to CLAUDE.md (≤ 15 lines)')] : []),
  ];
  record('docs-placement');
  if (agents !== null) record('agents-pointer');
  return issues;
};

export const violationKey = (x) => `${x.rule}|${x.file}|${x.name}`;

export const compareBaseline = (violations, baseline) => {
  const keys = new Set(violations.map(violationKey));
  return {
    fresh: violations.filter((x) => !baseline.includes(violationKey(x))),
    stale: baseline.filter((k) => !keys.has(k)),
  };
};
