import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { SheetCalculator } from './sheet-calc';
import { cellsIn } from './sheet-rules-cells-in';
import { compare } from './sheet-rules-compare';
import { shiftFormula } from './shift-formula';

export function evaluateConditionalFormats(workbook: SheetWorkbook) {
  const calc = new SheetCalculator(workbook);
  const matches: { sheet: string; ref: string; priority: number; style: unknown }[] = [];
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (!sheet) continue;
    const stopped = new Set<string>();
    for (const rule of [...sheet.conditionalFormats].sort((x, y) => x.priority - y.priority)) {
      const cells = cellsIn(calc, sheetId, rule.range);
      const nums = cells.map((c) => c.value).filter((v): v is number => typeof v === 'number');
      const avg = nums.length ? nums.reduce((s, v) => s + v, 0) / nums.length : 0;
      const sorted = [...nums].sort((a, b) => (rule.bottom ? a - b : b - a));
      const rank = rule.percent
        ? Math.max(1, Math.ceil((nums.length * (rule.rank ?? 10)) / 100))
        : (rule.rank ?? 10);
      const threshold = sorted[Math.min(rank, sorted.length) - 1];
      const counts = new Map<string, number>();
      for (const c of cells) counts.set(String(c.value), (counts.get(String(c.value)) ?? 0) + 1);
      for (const cell of cells) {
        if (stopped.has(cell.ref)) continue;
        let hit = false;
        try {
          if (rule.type === 'cellIs' && rule.operator)
            hit = compare(
              cell.value,
              rule.operator,
              calc.evaluateFormula(rule.formulae[0] ?? '0', sheetId),
              rule.formulae[1] ? calc.evaluateFormula(rule.formulae[1], sheetId) : undefined,
            );
          else if (rule.type === 'containsText')
            hit = String(cell.value ?? '')
              .toLowerCase()
              .includes((rule.text ?? '').toLowerCase());
          else if (rule.type === 'duplicate')
            hit = cell.value !== null && (counts.get(String(cell.value)) ?? 0) > 1;
          else if (rule.type === 'unique')
            hit = cell.value !== null && (counts.get(String(cell.value)) ?? 0) === 1;
          else if (
            rule.type === 'top10' &&
            typeof cell.value === 'number' &&
            threshold !== undefined
          )
            hit = rule.bottom ? cell.value <= threshold : cell.value >= threshold;
          else if (rule.type === 'aboveAverage' && typeof cell.value === 'number')
            hit = rule.aboveAverage === false ? cell.value < avg : cell.value > avg;
          else if (rule.type === 'expression' && rule.formulae[0]) {
            const shifted = shiftFormula(
              rule.formulae[0],
              cell.row - rule.range.startRow,
              cell.col - rule.range.startColumn,
            );
            hit = calc.evaluateFormula(shifted, sheetId) === true;
          }
        } catch (error) {
          ignoreCaughtError(
            'evaluate conditional formats in sheet rules',
            error,
            'formula error reads as no match',
          );
          hit = false;
        }
        if (hit) {
          matches.push({
            sheet: sheet.name,
            ref: cell.ref,
            priority: rule.priority,
            style: rule.style,
          });
          if (rule.stopIfTrue) stopped.add(cell.ref);
        }
      }
    }
  }
  return matches;
}
