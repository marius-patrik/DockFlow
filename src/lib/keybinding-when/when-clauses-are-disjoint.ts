import { parseWhenClause } from './parse-when-clause';
import type { WhenClauseNode, WhenClauseValue } from './when-clause-types';

function conjuncts(node: WhenClauseNode): WhenClauseNode[] {
  return node.kind === 'and' ? [...conjuncts(node.left), ...conjuncts(node.right)] : [node];
}

/**
 * Fold negated equality into its `!=` / `==` form and double negation
 * away, so `!(a == 'x')` compares equal to `a != 'x'` below.
 */
function unwrapNegation(node: WhenClauseNode): WhenClauseNode {
  if (node.kind !== 'not') return node;
  const inner = node.expr;
  if (inner.kind === 'not') return unwrapNegation(inner.expr);
  if (inner.kind === 'equals') return { kind: 'not-equals', name: inner.name, value: inner.value };
  if (inner.kind === 'not-equals') return { kind: 'equals', name: inner.name, value: inner.value };
  return node;
}

function isNegationOf(a: WhenClauseNode, b: WhenClauseNode): boolean {
  return (
    (a.kind === 'not' && JSON.stringify(a.expr) === JSON.stringify(b)) ||
    (b.kind === 'not' && JSON.stringify(b.expr) === JSON.stringify(a))
  );
}

/**
 * Numeric reading of an equality operand, mirroring the evaluator's
 * loose comparison (`count == '2'`, `flag == 1` for `flag: true`):
 * booleans and numeric strings count, blank strings never do.
 */
function numericValue(value: WhenClauseValue): number | null {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return value;
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * True when `name == a` and `name == b` accept exactly the same
 * context values under the evaluator's loose equality — so `'2'`
 * and `2` (or `true` and `1`) coincide and are NOT disjoint, while
 * `'terminal'` and `'files'` never do.
 */
function equalitySetsEqual(a: WhenClauseValue, b: WhenClauseValue): boolean {
  if (a === b) return true;
  const numericA = numericValue(a);
  const numericB = numericValue(b);
  return numericA !== null && numericB !== null && numericA === numericB;
}

function pairIsDisjoint(rawA: WhenClauseNode, rawB: WhenClauseNode): boolean {
  const a = unwrapNegation(rawA);
  const b = unwrapNegation(rawB);
  if (isNegationOf(a, b)) return true;
  if (a.kind === 'equals' && b.kind === 'equals' && a.name === b.name) {
    return !equalitySetsEqual(a.value, b.value);
  }
  if (a.kind === 'equals' && b.kind === 'not-equals' && a.name === b.name) {
    return equalitySetsEqual(a.value, b.value);
  }
  if (a.kind === 'not-equals' && b.kind === 'equals' && a.name === b.name) {
    return equalitySetsEqual(a.value, b.value);
  }
  // `!key` against an equality whose every accepted value is truthy
  // (`key == true`, `key == 'terminal'`). Not `key == false`: the
  // string '0' is truthy yet loosely equals false.
  const negatedKey = a.kind === 'not' && a.expr.kind === 'key' ? a.expr.name : null;
  const otherNegatedKey = b.kind === 'not' && b.expr.kind === 'key' ? b.expr.name : null;
  if (negatedKey !== null && b.kind === 'equals' && b.name === negatedKey) {
    return b.value !== '' && numericValue(b.value) !== 0;
  }
  if (otherNegatedKey !== null && a.kind === 'equals' && a.name === otherNegatedKey) {
    return a.value !== '' && numericValue(a.value) !== 0;
  }
  // Bare `key` against `key == ''`: only the empty string accepts,
  // and it is falsy. (`key == 0` still admits the truthy '0'.)
  if (a.kind === 'key' && b.kind === 'equals' && b.name === a.name) return b.value === '';
  if (b.kind === 'key' && a.kind === 'equals' && a.name === b.name) return a.value === '';
  return false;
}

/**
 * True when two when-clauses provably cannot both hold, so commands
 * sharing a binding under them do not conflict. Conservative: only
 * negation, same-key equality/inequality under the evaluator's loose
 * comparison, and the truthiness cases above count (including inside
 * `&&` conjunctions); anything else may overlap.
 */
export function whenClausesAreDisjoint(a: string | undefined, b: string | undefined): boolean {
  if (!a?.trim() || !b?.trim()) return false;
  const parsedA = parseWhenClause(a);
  const parsedB = parseWhenClause(b);
  if (!parsedA.ok || !parsedB.ok) return false;
  for (const left of conjuncts(parsedA.node)) {
    for (const right of conjuncts(parsedB.node)) {
      if (pairIsDisjoint(left, right)) return true;
    }
  }
  return false;
}
