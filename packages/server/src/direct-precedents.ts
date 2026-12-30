import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { MAX_RANGE_CELLS } from './sheet-audit';
import { key } from './sheet-audit-key';
import { parseFormula } from './sheet-audit-parse-formula';
import { sheetByName } from './sheet-audit-sheet-by-name';
import type { FormulaNode } from './sheet-formula-parser';

/** Direct precedent cells of one formula (ranges capped, names resolved). */
export function directPrecedents(
  wb: SheetWorkbook,
  sheetId: string,
  row: number,
  formula: string,
  seenNames = new Set<string>(),
): { cells: { sheetId: string; row: number; col: number }[]; truncated: boolean } {
  const cells: { sheetId: string; row: number; col: number }[] = [];
  let truncated = false;
  const walk = (node: FormulaNode, currentSheet: string) => {
    switch (node.kind) {
      case 'ref':
        cells.push({
          sheetId: sheetByName(wb, node.sheet ?? wb.sheets[currentSheet]?.name),
          row: node.row,
          col: node.col,
        });
        break;
      case 'range': {
        const id = sheetByName(wb, node.sheet ?? wb.sheets[currentSheet]?.name);
        for (let r = node.r1; r <= node.r2 && !truncated; r++)
          for (let c = node.c1; c <= node.c2; c++) {
            if (cells.length >= MAX_RANGE_CELLS) {
              truncated = true;
              break;
            }
            cells.push({ sheetId: id, row: r, col: c });
          }
        break;
      }
      case 'name': {
        const scopeId = node.sheet ? sheetByName(wb, node.sheet) : currentSheet;
        const defined =
          wb.definedNames.find(
            (d) => d.scopeSheetId === scopeId && d.name.toLowerCase() === node.name.toLowerCase(),
          ) ??
          wb.definedNames.find(
            (d) => !d.scopeSheetId && d.name.toLowerCase() === node.name.toLowerCase(),
          );
        if (!defined) break;
        const nameKey = `${defined.scopeSheetId ?? ''}:${defined.name.toLowerCase()}`;
        if (seenNames.has(nameKey)) break;
        seenNames.add(nameKey);
        const inner = directPrecedents(
          wb,
          defined.scopeSheetId ?? currentSheet,
          row,
          defined.refersTo,
          seenNames,
        );
        cells.push(...inner.cells);
        truncated ||= inner.truncated;
        break;
      }
      case 'unary':
        walk(node.arg, currentSheet);
        break;
      case 'binary':
        walk(node.left, currentSheet);
        walk(node.right, currentSheet);
        break;
      case 'call':
        for (const arg of node.args) walk(arg, currentSheet);
        break;
      default:
        break;
    }
  };
  walk(parseFormula(wb, sheetId, row, formula), sheetId);
  const seen = new Set<string>();
  return {
    cells: cells.filter((c) => {
      const k = key(c.sheetId, c.row, c.col);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
    truncated,
  };
}
