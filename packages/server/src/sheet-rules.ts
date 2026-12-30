import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { FormulaParser } from './sheet-formula-parser';

/** Conditional-format + data-validation evaluation (server, .agents/notes/plans/sheet-app.md). */

function cellsIn(
  calc: SheetCalculator,
  sheetId: string,
  range: { startRow: number; startColumn: number; endRow: number; endColumn: number },
) {
  const out: { row: number; col: number; ref: string; value: CellValue }[] = [];
  for (let r = range.startRow; r <= range.endRow; r++)
    for (let c = range.startColumn; c <= range.endColumn; c++)
      out.push({
        row: r,
        col: c,
        ref: `${columnLetters(c)}${r + 1}`,
        value: calc.cellValue(sheetId, r, c),
      });
  return out;
}

function compare(value: CellValue, operator: string, a: CellValue, b?: CellValue): boolean {
  const num = (v: CellValue) => (typeof v === 'number' ? v : Number(v));
  switch (operator) {
    case 'greaterThan':
      return num(value) > num(a);
    case 'lessThan':
      return num(value) < num(a);
    case 'greaterThanOrEqual':
      return num(value) >= num(a);
    case 'lessThanOrEqual':
      return num(value) <= num(a);
    case 'between':
      return num(value) >= num(a) && num(value) <= num(b ?? a);
    case 'notBetween':
      return num(value) < num(a) || num(value) > num(b ?? a);
    case 'equal':
      return String(value ?? '').toLowerCase() === String(a ?? '').toLowerCase();
    case 'notEqual':
      return String(value ?? '').toLowerCase() !== String(a ?? '').toLowerCase();
    default:
      return false;
  }
}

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

/** Shift relative refs in a formula by row/col offsets (CF expression rules). */
export function shiftFormula(formula: string, dRow: number, dCol: number): string {
  return formula.replace(/(\$?)([A-Za-z]{1,3})(\$?)(\d+)/g, (m, dc, letters, dr, row) => {
    let col = 0;
    for (const ch of letters.toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
    col -= 1;
    if (!dc) col += dCol;
    let r = Number(row) - 1;
    if (!dr) r += dRow;
    if (col < 0 || r < 0) return '#REF!';
    return `${dc}${columnLetters(col)}${dr}${r + 1}`;
  });
}

export function evaluateDataValidations(workbook: SheetWorkbook) {
  const calc = new SheetCalculator(workbook);
  const invalid: {
    sheet: string;
    ref: string;
    value: CellValue;
    type: string;
    error?: string | undefined;
  }[] = [];
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (!sheet) continue;
    for (const rule of sheet.dataValidations) {
      if (rule.type === 'any') continue;
      for (const cell of cellsIn(calc, sheetId, rule.range)) {
        if (cell.value === null || cell.value === '') {
          if (!rule.allowBlank)
            invalid.push({
              sheet: sheet.name,
              ref: cell.ref,
              value: cell.value,
              type: rule.type,
              error: rule.error,
            });
          continue;
        }
        let ok = true;
        try {
          const a = rule.formulae[0] ? calc.evaluateFormula(rule.formulae[0], sheetId) : null;
          const b = rule.formulae[1] ? calc.evaluateFormula(rule.formulae[1], sheetId) : undefined;
          if (rule.type === 'whole')
            ok =
              typeof cell.value === 'number' &&
              Number.isInteger(cell.value) &&
              (!rule.operator || compare(cell.value, rule.operator, a, b));
          else if (rule.type === 'decimal' || rule.type === 'date' || rule.type === 'time')
            ok =
              typeof cell.value === 'number' &&
              (!rule.operator || compare(cell.value, rule.operator, a, b));
          else if (rule.type === 'textLength')
            ok = !!rule.operator && compare(String(cell.value).length, rule.operator, a, b);
          else if (rule.type === 'list') {
            const list = listValues(calc, workbook, sheetId, rule.formulae[0] ?? '');
            ok = list.some((v) => String(v).toLowerCase() === String(cell.value).toLowerCase());
          } else if (rule.type === 'custom' && rule.formulae[0]) {
            const shifted = shiftFormula(
              rule.formulae[0],
              cell.row - rule.range.startRow,
              cell.col - rule.range.startColumn,
            );
            ok = calc.evaluateFormula(shifted, sheetId) === true;
          }
        } catch (error) {
          ignoreCaughtError(
            'evaluate data validations in sheet rules',
            error,
            'formula error reads as no match',
          );
          ok = false;
        }
        if (!ok)
          invalid.push({
            sheet: sheet.name,
            ref: cell.ref,
            value: cell.value,
            type: rule.type,
            error: rule.error,
          });
      }
    }
  }
  return invalid;
}

function listValues(
  calc: SheetCalculator,
  workbook: SheetWorkbook,
  sheetId: string,
  formula: string,
): CellValue[] {
  const trimmed = formula.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed.slice(1, -1).split(',');
  const node = new FormulaParser(trimmed.replace(/^=/, '')).parse();
  void workbook;
  void sheetId;
  return calc.evaluateNode(node, sheetId);
}
