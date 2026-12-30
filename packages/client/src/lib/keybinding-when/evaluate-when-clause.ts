import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { parseWhenClause } from './parse-when-clause';
import type { ContextKeys, WhenClauseNode, WhenClauseValue } from './when-clause-types';

function isTruthy(value: ContextKeys[string]): boolean {
  if (value === undefined || value === false || value === 0 || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function valuesEqual(actual: ContextKeys[string], expected: WhenClauseValue): boolean {
  if (actual === expected) return true;
  if (actual === undefined || Array.isArray(actual)) return false;
  // VS Code compares numbers and numeric strings loosely (`count == '2'`).
  const actualNumber = Number(actual);
  const expectedNumber = Number(expected);
  return (
    String(actual).trim() !== '' &&
    String(expected).trim() !== '' &&
    !Number.isNaN(actualNumber) &&
    !Number.isNaN(expectedNumber) &&
    actualNumber === expectedNumber
  );
}

function evaluateNode(node: WhenClauseNode, context: ContextKeys): boolean {
  switch (node.kind) {
    case 'key':
      return isTruthy(context[node.name]);
    case 'not':
      return !evaluateNode(node.expr, context);
    case 'and':
      return evaluateNode(node.left, context) && evaluateNode(node.right, context);
    case 'or':
      return evaluateNode(node.left, context) || evaluateNode(node.right, context);
    case 'equals':
      return valuesEqual(context[node.name], node.value);
    case 'not-equals':
      return !valuesEqual(context[node.name], node.value);
    case 'matches': {
      const actual = context[node.name];
      if (actual === undefined || Array.isArray(actual)) return false;
      try {
        return new RegExp(node.pattern, node.flags).test(String(actual));
      } catch (error) {
        ignoreCaughtError(
          'evaluate when-clause regex',
          error,
          'an invalid user regex simply does not match',
        );
        return false;
      }
    }
    case 'in': {
      const actual = context[node.name];
      return Array.isArray(actual) && actual.some((entry) => valuesEqual(entry, node.value));
    }
  }
}

const parseCache = new Map<string, WhenClauseNode | null>();

/**
 * True when `expression` holds in `context`. Empty/absent means
 * always true; a malformed expression is false (never throws at
 * keydown time — the editor surfaces the parse error instead).
 */
export function whenClauseMatches(expression: string | undefined, context: ContextKeys): boolean {
  if (!expression?.trim()) return true;
  let node = parseCache.get(expression);
  if (node === undefined) {
    const parsed = parseWhenClause(expression);
    node = parsed.ok ? parsed.node : null;
    if (parseCache.size >= 256) parseCache.clear();
    parseCache.set(expression, node);
  }
  return node !== null && evaluateNode(node, context);
}
