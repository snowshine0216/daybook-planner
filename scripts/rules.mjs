// Pure repo rules (Rule 5: every correction becomes a deterministic check). I/O lives in check-rules.mjs.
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
const RULE_SOURCES = new Set(['scripts/rules.mjs', 'tests/scripts/rules.test.mjs']);
const isScript = (path) => /\.(m?js|cjs)$/.test(path);
const isCode = (path) => (isScript(path) || path.endsWith('.html')) && !path.startsWith('prototype/') && !path.startsWith('node_modules/');

const sizeRules = (path, text) => [
  ...(text.split('\n').length > MAX_MODULE_LINES ? [v('max-module-lines', path, 1, '', `${text.split('\n').length} lines > ${MAX_MODULE_LINES}`)] : []),
  ...functionSpans(text).filter((s) => s.lines > MAX_FUNCTION_LINES)
    .map((s) => v('max-function-lines', path, s.start, s.name, `${s.lines} lines > ${MAX_FUNCTION_LINES}`)),
];

// Real provider endpoints or key names: only the gateway may touch them, tests included (no live calls in tests).
const PROVIDER_RE = /aliyuncs\.com|deepseek\.com|openai\.com|anthropic\.com|generativelanguage\.googleapis|DASHSCOPE_(API_KEY|BASE_URL)|DEEPSEEK_API_KEY/i;
// Setting auth headers outside the gateway (tests may assert on them against a local stub).
const AUTH_RE = /['"]authorization['"]\s*[,:]|\bauthorization\s*:|\bBearer\s/i;

const LINE_RULES = [
  { rule: 'excuse-comment', when: (p) => !p.startsWith('tests/'), re: /(\/\/|\/\*|^\s*\*).*\b(should (never|not) happen|just in case|defensive(ly)?)\b/i },
  { rule: 'impure-lib', when: (p) => p.startsWith('js/lib/'), re: /\bconsole\.|\bDate\.now\(|\bnew Date\(\)|\bMath\.random\(|\bfetch\(|\bdocument\.|\bwindow\.|\blocalStorage\b/ },
  { rule: 'provider-outside-gateway', when: (p) => !GATEWAY_FILES.has(p) && !RULE_SOURCES.has(p), re: PROVIDER_RE },
  { rule: 'provider-outside-gateway', when: (p) => !GATEWAY_FILES.has(p) && !RULE_SOURCES.has(p) && !p.startsWith('tests/'), re: AUTH_RE },
];

const lineRules = (path, text) => text.split('\n').flatMap((line, i) => LINE_RULES
  .filter((r) => r.when(path) && r.re.test(line))
  .map((r) => v(r.rule, path, i + 1, line.trim().slice(0, 80), line.trim().slice(0, 120))));

const dedupe = (vs) => vs.filter((x, i) => vs.findIndex((y) => y.rule === x.rule && y.line === x.line) === i);

export const checkFile = ({ path, text }) => (isCode(path)
  ? dedupe([...(isScript(path) ? sizeRules(path, text) : []), ...lineRules(path, text)]) : []);

export const checkRoot = ({ rootFiles, agents }) => [
  ...rootFiles.filter((f) => f.endsWith('.md') && !ROOT_DOCS.has(f))
    .map((f) => v('docs-placement', f, 1, '', 'specs go in docs/, task lists in tasks/ (CLAUDE.md § Folder structure)')),
  ...(agents !== null && (!agents.includes('CLAUDE.md') || agents.split('\n').length > 15)
    ? [v('agents-pointer', 'AGENTS.md', 1, '', 'AGENTS.md must only point to CLAUDE.md (≤ 15 lines)')] : []),
];

export const violationKey = (x) => `${x.rule}|${x.file}|${x.name}`;

export const compareBaseline = (violations, baseline) => {
  const keys = new Set(violations.map(violationKey));
  return {
    fresh: violations.filter((x) => !baseline.includes(violationKey(x))),
    stale: baseline.filter((k) => !keys.has(k)),
  };
};
