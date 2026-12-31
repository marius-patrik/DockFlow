import type { Board } from '../board';
import type { CustomRule, RuleItem } from './custom-rules-types';
import { resolveCustomConstraints } from './resolve-custom-constraints';

/** Effective pair clearance: global/net-class floor raised by custom rules. */
export function customClearanceMm(
  rules: CustomRule[],
  a: RuleItem,
  b: RuleItem,
  floorMm: number,
  board?: Board,
): { clearanceMm: number; creepageMm: number; rule: string | null } {
  const resolved = resolveCustomConstraints(rules, a, b, board);
  const clearance = resolved.constraints.clearance;
  const creepage = resolved.constraints.creepage;
  const clearanceMm = Math.max(floorMm, clearance?.min ?? 0);
  const creepageMm = Math.max(clearanceMm, creepage?.min ?? 0);
  return {
    clearanceMm,
    creepageMm,
    rule:
      creepage?.min !== undefined && creepageMm > clearanceMm
        ? creepage.rule
        : (clearance?.rule ?? null),
  };
}
