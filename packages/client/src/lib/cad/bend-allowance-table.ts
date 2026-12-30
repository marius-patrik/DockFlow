import type { CadSheetMetalRule } from '../cad-types';
import { bendAllowance } from './bend-allowance';
import { bendDeduction } from './bend-deduction';
import { bendSetback } from './bend-setback';
import type { CadBendAllowanceRow } from './sheet-metal';

/** Allowance/deduction table for the rule across bend angles. */
export function bendAllowanceTable(rule: CadSheetMetalRule): CadBendAllowanceRow[] {
  return [30, 45, 60, 90, 120, 135, 150, 180].map((angle) => ({
    angle,
    allowance: bendAllowance(angle, rule.bendRadius, rule.thickness, rule.kFactor),
    deduction: bendDeduction(angle, rule.bendRadius, rule.thickness, rule.kFactor),
    setback: bendSetback(angle, rule.bendRadius, rule.thickness),
  }));
}
