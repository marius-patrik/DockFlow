import { parseWhenClause } from './parse-when-clause';
import type { WhenClauseNode } from './when-clause-types';

function conjuncts(node: WhenClauseNode): WhenClauseNode[] {
  return node.kind === 'and' ? [...conjuncts(node.left), ...conjuncts(node.right)] : [node];
}

function isNegationOf(a: WhenClauseNode, b: WhenClauseNode): boolean {
  return (
    (a.kind === 'not' && JSON.stringify(a.expr) === JSON.stringify(b)) ||
    (b.kind === 'not' && JSON.stringify(b.expr) === JSON.stringify(a))
  );
}

function isContradictoryEquality(a: WhenClauseNode, b: WhenClauseNode): boolean {
  if (a.kind !== 'equals' || b.kind !== 'equals' || a.name !== b.name) return false;
  return String(a.value) !== String(b.value);
}

/**
 * True when two when-clauses provably cannot both hold, so commands
 * sharing a binding under them do not conflict. Conservative: only
 * negation and same-key-different-value equality (including inside
 * `&&` conjunctions) count; anything else may overlap.
 */
export function whenClausesAreDisjoint(
  a: string | undefined,
  b: string | undefined,
): boolean {
  if (!a?.trim() || !b?.trim()) return false;
  const parsedA = parseWhenClause(a);
  const parsedB = parseWhenClause(b);
  if (!parsedA.ok || !parsedB.ok) return false;
  for (const left of conjuncts(parsedA.node)) {
    for (const right of conjuncts(parsedB.node)) {
      if (isNegationOf(left, right) || isContradictoryEquality(left, right)) return true;
    }
  }
  return false;
}
