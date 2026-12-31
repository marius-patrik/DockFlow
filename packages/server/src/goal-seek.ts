import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseSheetRef } from './parse-sheet-ref';
import { withComputedValues } from './sheet-calc';
import type { GoalSeekResult } from './sheet-what-if';
import { cellAt } from './sheet-what-if-cell-at';
import { evaluateWith } from './sheet-what-if-evaluate-with';
import { writeCell } from './sheet-what-if-write-cell';

/** Excel Goal Seek: set cell -> to value, by changing cell (secant). */
export function goalSeek(
  workbook: SheetWorkbook,
  input: { setCell: string; toValue: number; byChangingCell: string },
): GoalSeekResult {
  const setAt = parseSheetRef(workbook, input.setCell);
  const changeAt = parseSheetRef(workbook, input.byChangingCell);
  if (!cellAt(workbook, setAt)?.f) throw new Error('Set cell must contain a formula');
  if (cellAt(workbook, changeAt)?.f) throw new Error('Changing cell must not contain a formula');
  if (!Number.isFinite(input.toValue)) throw new Error('Goal Seek target must be a finite number');
  const start = cellAt(workbook, changeAt)?.v;
  const originalValue = typeof start === 'number' ? start : 0;
  let x0 = originalValue;
  const f = (x: number) =>
    evaluateWith(workbook, [{ at: changeAt, value: x }], setAt) - input.toValue;
  const tolerance = 1e-9 * Math.max(1, Math.abs(input.toValue));
  let f0 = f(x0);
  const originalResult = f0 + input.toValue;
  // Already at the target: report success without touching the changing
  // cell (a secant step from here would move it for no reason).
  if (Math.abs(f0) <= tolerance) {
    return {
      workbook: withComputedValues(structuredClone(workbook)),
      found: true,
      iterations: 0,
      changingValue: x0,
      resultValue: f0 + input.toValue,
      targetValue: input.toValue,
    };
  }
  let x1 = x0 === 0 ? 1 : x0 * 1.01 + 0.01;
  let f1 = f(x1);
  let iterations = 0;
  while (Math.abs(f1) > tolerance && iterations < 100) {
    iterations += 1;
    const slope = f1 - f0;
    if (slope === 0 || !Number.isFinite(slope)) break;
    const next = x1 - (f1 * (x1 - x0)) / slope;
    if (!Number.isFinite(next)) break;
    x0 = x1;
    f0 = f1;
    x1 = next;
    f1 = f(x1);
  }
  const found = Math.abs(f1) <= Math.max(tolerance, 1e-7 * Math.max(1, Math.abs(input.toValue)));
  const copy = structuredClone(workbook);
  // Only a found solution is written back: callers apply the returned
  // workbook unconditionally, so a failed seek must not move the
  // changing cell to the last (wrong) secant iterate.
  if (found) writeCell(copy, changeAt, { v: x1 });
  return {
    workbook: withComputedValues(copy),
    found,
    iterations,
    changingValue: found ? x1 : originalValue,
    resultValue: found ? f1 + input.toValue : originalResult,
    targetValue: input.toValue,
  };
}
