// Resolve lexical constants within their declaring block. Ambiguous imports in the pure core fail closed.
import ts from 'typescript';

const literalBinding = (id) => {
  for (let scope = id.parent; scope; scope = scope.parent) {
    if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
    for (const line of scope.statements) {
      if (!ts.isVariableStatement(line)) continue;
      const list = line.declarationList;
      for (const decl of list.declarations) {
        if (!ts.isIdentifier(decl.name) || decl.name.text !== id.text) continue;
        return list.flags & ts.NodeFlags.Const ? decl.initializer : undefined;
      }
    }
  }
  return undefined;
};

export const resolveAlias = (node, seen = new Set()) => {
  if (!node || seen.has(node)) return undefined;
  if (ts.isParenthesizedExpression(node)) return resolveAlias(node.expression, seen);
  const binding = ts.isIdentifier(node) && literalBinding(node);
  return binding ? resolveAlias(binding, new Set([...seen, node])) : node;
};

const forbidden = (target, key) => {
  if (target === 'globalThis') return ['Date','Math','fetch','document','window','localStorage','sessionStorage'].includes(key);
  if (target === 'Date') return !key || key === 'now';
  return target === 'Math' && (!key || key === 'random');
};

const keyOf = (name, fold) => ts.isComputedPropertyName(name) ? fold(name.expression) : name.text;

export const clockReference = (node, fold) => {
  if (ts.isVariableDeclaration(node)) {
    const target = resolveAlias(node.initializer)?.text;
    if (ts.isObjectBindingPattern(node.name)) {
      return node.name.elements.some(e => forbidden(target, keyOf(e.propertyName ?? e.name, fold)));
    }
    if (['Date', 'Math', 'globalThis'].includes(target) && ts.isIdentifier(node.initializer)) return true;
  }
  if (!ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node)) return false;
  const key = node.name?.text ?? fold(node.argumentExpression);
  return forbidden(resolveAlias(node.expression)?.text, key);
};
