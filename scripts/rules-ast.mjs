// Syntax-aware AST checks for Daybook boundaries (C06, D2). Uses TypeScript's parser (zero emit).
import ts from 'typescript';
import { isBuiltin } from 'node:module';
import { resolveAlias, clockReference } from './rule-aliases.mjs';

const PROVIDER_RE = /aliyuncs\.com|deepseek\.com|openai\.com|anthropic\.com|generativelanguage\.googleapis|DASHSCOPE_(API_KEY|BASE_URL)|DEEPSEEK_API_KEY/i;
const IMPURE_GLOBALS = new Set(['console', 'fetch', 'document', 'window', 'localStorage', 'sessionStorage', 'XMLHttpRequest', 'WebSocket']);
const IMPURE_IMPORT_RE = /^node:|(^|\/)(io|app|views|server)\//;
const PROTO_IMPORT_RE = /(^|\/)prototype(\/|$)/;

const foldString = (value, depth = 0) => {
  if (depth > 12) return null;
  const node = resolveAlias(value);
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    const parts = node.templateSpans.map(s => foldString(s.expression, depth + 1));
    if (parts.includes(null)) return null;
    return node.head.text + node.templateSpans.map((s, i) => parts[i] + s.literal.text).join('');
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const [l, r] = [foldString(node.left, depth + 1), foldString(node.right, depth + 1)];
    return l !== null && r !== null ? l + r : null;
  }
  return null;
};

const importSpecifier = (node) => {
  if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) return foldString(node.moduleSpecifier);
  if (ts.isCallExpression(node) && node.arguments.length >= 1) {
    const isDyn = node.expression.kind === ts.SyntaxKind.ImportKeyword;
    const isReq = ts.isIdentifier(node.expression) && node.expression.text === 'require';
    if (isDyn || isReq) return foldString(node.arguments[0]) ?? '<unresolved>';
  }
  return null;
};

const isBareRef = (node) => {
  const p = node.parent;
  if (!p) return true;
  if (ts.isPropertyAccessExpression(p) && p.name === node) return false;
  if (ts.isPropertyAssignment(p) && p.name === node) return false;
  if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p)) && p.name === node) return false;
  if (ts.isImportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p)) return false;
  return true;
};

const isImpureNode = (node) => {
  if (clockReference(node, foldString)) return true;
  if (ts.isCallExpression(node) && resolveAlias(node.expression)?.text === 'Date') return true;
  if (ts.isIdentifier(node) && IMPURE_GLOBALS.has(node.text) && isBareRef(node)) return true;
  if (ts.isPropertyAccessExpression(node)) {
    const obj = ts.isIdentifier(node.expression) ? node.expression.text : '';
    if (obj === 'globalThis' && IMPURE_GLOBALS.has(node.name.text)) return true;
    if (obj === 'Date' && node.name.text === 'now') return true;
    if (obj === 'Math' && node.name.text === 'random') return true;
  }
  if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'globalThis') {
    const key = foldString(node.argumentExpression);
    return Boolean(key && IMPURE_GLOBALS.has(key));
  }
  return ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Date' && (node.arguments?.length ?? 0) === 0;
};

const isAuthHeaderNode = (node) => {
  if (ts.isPropertyAssignment(node)) {
    const name = ts.isIdentifier(node.name) ? node.name.text : foldString(node.name);
    if (name && name.toLowerCase() === 'authorization') return true;
  }
  if (ts.isElementAccessExpression(node) && foldString(node.argumentExpression)?.toLowerCase() === 'authorization') {
    return ts.isBinaryExpression(node.parent) && node.parent.left === node;
  }
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'set') {
    return foldString(node.arguments[0])?.toLowerCase() === 'authorization';
  }
  const s = foldString(node);
  return Boolean(s && /^Bearer\s/i.test(s));
};

const isProviderNode = (node, { checkAuth, isFrontend }) => {
  const spec = importSpecifier(node);
  if (spec && isFrontend && /(^|\/)providers\.mjs$/.test(spec)) return true;
  if (ts.isIdentifier(node) && PROVIDER_RE.test(node.text)) return true;
  const str = foldString(node);
  if (str && PROVIDER_RE.test(str)) return true;
  return checkAuth && isAuthHeaderNode(node);
};

const makeHit = (rule, path, lines, sf, pos, lineOffset = 0) => {
  const line = sf.getLineAndCharacterOfPosition(pos).line + 1 + lineOffset;
  const text = (lines[line - 1] ?? '').trim();
  return { rule, file: path, line, name: text.slice(0, 80), detail: text.slice(0, 120) };
};

const visitSource = (sf, path, lines, opts, lineOffset = 0) => {
  const out = [];
  const walk = (node) => {
    const spec = importSpecifier(node);
    if (spec && PROTO_IMPORT_RE.test(spec)) out.push(makeHit('prototype-import', path, lines, sf, node.getStart(sf), lineOffset));
    if (opts.checkImpure && (spec === '<unresolved>' || (spec && (isBuiltin(spec) || IMPURE_IMPORT_RE.test(spec))) || isImpureNode(node))) {
      out.push(makeHit('impure-lib', path, lines, sf, node.getStart(sf), lineOffset));
    }
    if (opts.checkProvider && isProviderNode(node, opts)) {
      out.push(makeHit('provider-outside-gateway', path, lines, sf, node.getStart(sf), lineOffset));
    }
    ts.forEachChild(node, walk);
  };
  walk(sf);
  return out;
};

export const checkAst = ({ path, text, checkImpure, checkProvider, checkAuth }) => {
  const lines = text.split('\n');
  const opts = { checkImpure, checkProvider, checkAuth, isFrontend: path.startsWith('js/') };
  if (path.endsWith('.html')) {
    return [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].flatMap((m) => {
      const offset = text.slice(0, m.index).split('\n').length - 1;
      const sf = ts.createSourceFile(path + '.js', m[1], ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      return visitSource(sf, path, lines, opts, offset);
    });
  }
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return visitSource(sf, path, lines, opts, 0);
};
