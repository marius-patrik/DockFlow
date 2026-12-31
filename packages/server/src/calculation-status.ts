import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { calculationSettings } from './calculation-settings';
import { dependencyOrder } from './dependency-order';
import { externalReferences } from './external-references';
import { formulaCells } from './formula-cells';
import { type CellValue, SheetCalculator } from './sheet-calc';
import type { CalculationStatus } from './sheet-calculation';

export function calculationStatus(wb: SheetWorkbook): CalculationStatus {
  const settings = calculationSettings(wb);
  const cells = formulaCells(wb);
  const { levels, circular } = dependencyOrder(wb);
  const calc = new SheetCalculator(wb);
  const dirty: CalculationStatus['dirty'] = [];
  const links = new Set<string>();
  for (const cell of cells) {
    for (const link of externalReferences(cell.formula)) links.add(link);
    let computed: CellValue = null;
    try {
      computed = calc.cellValue(cell.sheetId, cell.row, cell.col);
    } catch (error) {
      ignoreCaughtError(
        'calculation status in sheet calculation',
        error,
        'formula error reads as an empty cell value',
      );
      computed = null;
    }
    if (cell.volatile || computed !== cell.stored)
      dirty.push({ sheet: cell.sheet, ref: cell.ref, stored: cell.stored, computed });
  }
  return {
    settings,
    formulaCells: cells.length,
    dirty,
    volatile: cells.filter((c) => c.volatile).map((c) => `${c.sheet}!${c.ref}`),
    dataTables: cells.filter((c) => c.dataTable).map((c) => `${c.sheet}!${c.ref}`),
    circular: circular.map((c) => `${c.sheet}!${c.ref}`),
    externalLinks: [...links],
    externalLinkPrompt:
      settings.externalLinkUpdate === 'auto'
        ? 'update'
        : settings.externalLinkUpdate === 'manual'
          ? 'ask'
          : 'keepStored',
    dependencyLevels: levels.length,
    needsCalculation: dirty.length > 0,
  };
}
