import type { Board } from '../board';
import { conditionMatches } from './condition-matches';
import type { CustomRule, RuleItem } from './custom-rules-types';
import type { ResolvedConstraint, RuleResolution } from './resolved-constraint';

export function resolveCustomConstraints(
  rules: CustomRule[],
  a: RuleItem,
  b?: RuleItem,
  board?: Board,
): RuleResolution {
  const matching: string[] = [];
  const constraints: RuleResolution['constraints'] = {};
  for (const rule of rules) {
    if (rule.layers && rule.layers.length > 0) {
      if (!rule.layers.includes(a.layer)) continue;
      if (b && !rule.layers.includes(b.layer)) continue;
    }
    if (!conditionMatches(rule.condition, a, b, board)) continue;
    matching.push(rule.name);
    for (const constraint of rule.constraints) {
      const previous = constraints[constraint.kind];
      constraints[constraint.kind] = {
        ...previous,
        ...Object.fromEntries(
          Object.entries(constraint).filter(([, value]) => value !== undefined),
        ),
        kind: constraint.kind,
        rule: rule.name,
        severity: rule.severity ?? 'error',
      } as ResolvedConstraint;
    }
  }
  return { matching, constraints };
}
