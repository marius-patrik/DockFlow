import type { CustomConstraint, CustomConstraintKind } from './custom-rules-types';

export interface ResolvedConstraint extends CustomConstraint {
  rule: string;
  severity: 'error' | 'warning' | 'ignore';
}

export interface RuleResolution {
  matching: string[];
  constraints: Partial<Record<CustomConstraintKind, ResolvedConstraint>>;
}
