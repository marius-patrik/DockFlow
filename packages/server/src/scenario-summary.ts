import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseSheetRef } from './parse-sheet-ref';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { cellAt } from './sheet-what-if-cell-at';
import { showScenario } from './show-scenario';

/** Scenario summary report on a new sheet (changing + result cells). */
export function scenarioSummary(
  workbook: SheetWorkbook,
  resultCells: string[],
): { workbook: SheetWorkbook; sheetName: string } {
  const scenarios = workbook.scenarios ?? [];
  if (scenarios.length === 0) throw new Error('No scenarios to summarise');
  const copy = structuredClone(workbook);
  const sheetId = `sheet-${Date.now().toString(36)}`;
  let sheetName = 'Scenario Summary';
  let suffix = 2;
  while (copy.sheetOrder.some((id) => copy.sheets[id]?.name === sheetName)) {
    sheetName = `Scenario Summary ${suffix}`;
    suffix += 1;
  }
  const changingRefs = [...new Set(scenarios.flatMap((s) => s.changingCells.map((c) => c.ref)))];
  const results = resultCells.length
    ? resultCells
    : [...new Set(scenarios.flatMap((s) => s.resultCells))];
  const cellData: Record<string, Record<string, { v: CellValue }>> = {};
  const put = (row: number, col: number, v: CellValue) => {
    cellData[String(row)] ??= {};
    const rowData = cellData[String(row)] as Record<string, { v: CellValue }>;
    rowData[String(col)] = { v };
  };
  put(0, 0, 'Scenario Summary');
  put(1, 0, '');
  put(1, 1, 'Current Values');
  scenarios.forEach((s, i) => {
    put(1, i + 2, s.name);
  });
  let row = 2;
  put(row, 0, 'Changing Cells');
  row += 1;
  for (const ref of changingRefs) {
    put(row, 0, ref);
    const at = parseSheetRef(workbook, ref);
    put(row, 1, cellAt(workbook, at)?.v ?? null);
    scenarios.forEach((s, i) => {
      put(row, i + 2, s.changingCells.find((c) => c.ref === ref)?.value ?? null);
    });
    row += 1;
  }
  put(row, 0, 'Result Cells');
  row += 1;
  for (const ref of results) {
    put(row, 0, ref);
    const at = parseSheetRef(workbook, ref);
    put(row, 1, new SheetCalculator(workbook).cellValue(at.sheetId, at.row, at.col));
    scenarios.forEach((s, i) => {
      const shown = showScenario(workbook, s.id).workbook;
      put(row, i + 2, new SheetCalculator(shown).cellValue(at.sheetId, at.row, at.col));
    });
    row += 1;
  }
  copy.sheets[sheetId] = {
    ...structuredClone(
      copy.sheets[copy.sheetOrder[0] as string] as SheetWorkbook['sheets'][string],
    ),
    id: sheetId,
    name: sheetName,
    cellData,
    mergeData: [],
    tables: [],
    hyperlinks: [],
    conditionalFormats: [],
    charts: [],
    dataValidations: [],
  };
  copy.sheetOrder.push(sheetId);
  return { workbook: copy, sheetName };
}
