import type {
  SheetFindOptions,
  SheetReplaceResult,
} from '@dockflow/plugin-sheet/functions/sheet-find-replace';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { resolveGoTo } from './resolve-go-to';
import { cellText } from './sheet-find-replace-cell-text';
import { locatedCells } from './sheet-find-replace-located-cells';
import { wildcardSource } from './wildcard-source';

/**
 * Replace in values or formulas. Wildcards match for find; replacement
 * substitutes the matched span (Excel behaviour for * / ? patterns).
 * `onlyRef` ("Sheet!A1" or "A1" with sheetName) replaces one cell.
 */
export function replaceInWorkbook(
  workbook: SheetWorkbook,
  options: SheetFindOptions & { replacement: string; onlyRef?: string | undefined },
): SheetReplaceResult {
  if (!options.query) return { workbook, replaced: 0 };
  const lookIn = options.lookIn ?? 'values';
  const global = new RegExp(
    options.entireCell ? `^${wildcardSource(options.query)}$` : wildcardSource(options.query),
    options.matchCase ? 'g' : 'gi',
  );
  const only = options.onlyRef ? resolveGoTo(workbook, options.onlyRef) : null;
  const next: SheetWorkbook = structuredClone(workbook);
  let replaced = 0;
  for (const { sheet, row, column, cell } of locatedCells(next, options.sheetName)) {
    if (
      only &&
      (sheet.name !== only.sheet ||
        row !== only.range.startRow ||
        column !== only.range.startColumn)
    )
      continue;
    const text = cellText(cell, lookIn);
    if (text === null) continue;
    global.lastIndex = 0;
    if (!global.test(text)) continue;
    global.lastIndex = 0;
    const updated = text.replace(global, options.replacement);
    if (lookIn === 'formulas' && cell.f) {
      cell.f = updated.startsWith('=') ? updated.slice(1) : updated;
    } else if (
      typeof cell.v === 'number' &&
      updated.trim() !== '' &&
      Number.isFinite(Number(updated))
    ) {
      cell.v = Number(updated);
    } else if (typeof cell.v === 'boolean' && /^(true|false)$/i.test(updated.trim())) {
      cell.v = updated.trim().toLowerCase() === 'true';
    } else {
      cell.v = updated;
      if (cell.t === 2 || cell.t === 3) cell.t = 1;
    }
    replaced++;
  }
  return { workbook: next, replaced };
}
