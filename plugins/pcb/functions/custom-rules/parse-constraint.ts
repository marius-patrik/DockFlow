import {
  CUSTOM_RULE_CONSTRAINTS,
  type CustomConstraint,
  type CustomRuleError,
  type DruNode,
} from './custom-rules-types';
import { parseRuleLength } from './parse-rule-length';

export function parseConstraint(node: DruNode, errors: CustomRuleError[]): CustomConstraint | null {
  const kindText = node.args.find((arg): arg is string => typeof arg === 'string');
  const spec = CUSTOM_RULE_CONSTRAINTS.find((entry) => entry.kind === kindText);
  if (!spec) {
    errors.push({
      line: node.line,
      column: node.column,
      message: `Unknown constraint "${kindText ?? ''}" (known: ${CUSTOM_RULE_CONSTRAINTS.map((entry) => entry.kind).join(', ')})`,
    });
    return null;
  }
  const constraint: CustomConstraint = { kind: spec.kind };
  for (const arg of node.args) {
    if (typeof arg === 'string') {
      if (arg === spec.kind) continue;
      if (spec.shape === 'enum') constraint.value = arg;
      if (spec.shape === 'disallow')
        constraint.value = constraint.value ? `${constraint.value} ${arg}` : arg;
      continue;
    }
    if (!['min', 'opt', 'max'].includes(arg.head)) {
      errors.push({
        line: arg.line,
        column: arg.column,
        message: `Unknown constraint bound "${arg.head}" (use min/opt/max)`,
      });
      continue;
    }
    const raw = arg.args.find((entry): entry is string => typeof entry === 'string');
    const value = raw === undefined ? null : parseRuleLength(raw);
    if (value === null || value < 0) {
      errors.push({
        line: arg.line,
        column: arg.column,
        message: `Bad ${spec.kind} ${arg.head} value "${raw ?? ''}" (use e.g. 0.5mm, 20mil)`,
      });
      continue;
    }
    constraint[arg.head as 'min' | 'opt' | 'max'] =
      spec.shape === 'count' ? Math.round(value) : value;
  }
  if (spec.shape === 'disallow') {
    const kinds = (constraint.value ?? '').split(' ').filter(Boolean);
    const bad = kinds.filter((kind) => !(spec.enumValues ?? []).includes(kind));
    if (kinds.length === 0 || bad.length > 0) {
      errors.push({
        line: node.line,
        column: node.column,
        message: `disallow needs item kinds from ${(spec.enumValues ?? []).join('/')} (got "${constraint.value ?? ''}")`,
      });
      return null;
    }
    constraint.value = [...new Set(kinds)].join(' ');
  } else if (spec.shape === 'enum') {
    if (!constraint.value || !(spec.enumValues ?? []).includes(constraint.value)) {
      errors.push({
        line: node.line,
        column: node.column,
        message: `${spec.kind} needs one of ${(spec.enumValues ?? []).join('/')}`,
      });
      return null;
    }
  } else if (
    constraint.min === undefined &&
    constraint.opt === undefined &&
    constraint.max === undefined
  ) {
    errors.push({
      line: node.line,
      column: node.column,
      message: `${spec.kind} needs a (min …), (opt …) or (max …) bound`,
    });
    return null;
  }
  if (
    constraint.min !== undefined &&
    constraint.max !== undefined &&
    constraint.min > constraint.max
  ) {
    errors.push({
      line: node.line,
      column: node.column,
      message: `${spec.kind} min ${constraint.min} exceeds max ${constraint.max}`,
    });
    return null;
  }
  return constraint;
}
