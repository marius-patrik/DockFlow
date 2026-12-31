import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function workbookStatistics(workbook: SheetWorkbook) {
  const stats = {
    sheets: workbook.sheetOrder.length,
    hiddenSheets: 0,
    cellsWithData: 0,
    formulas: 0,
    numbers: 0,
    textCells: 0,
    booleans: 0,
    errors: 0,
    words: 0,
    mergedRanges: 0,
    tables: 0,
    charts: 0,
    hyperlinks: 0,
    dataValidations: 0,
    conditionalFormats: 0,
    definedNames: workbook.definedNames.length,
    comments: workbook.comments.length,
    unresolvedComments: workbook.comments.filter((c) => !c.resolved).length,
    notes: workbook.notes.length,
  };
  for (const sheet of Object.values(workbook.sheets)) {
    if (sheet.hidden) stats.hiddenSheets++;
    stats.mergedRanges += sheet.mergeData.length;
    stats.tables += sheet.tables.length;
    stats.charts += sheet.charts.length;
    stats.hyperlinks += sheet.hyperlinks.length;
    stats.dataValidations += sheet.dataValidations.length;
    stats.conditionalFormats += sheet.conditionalFormats.length;
    for (const cols of Object.values(sheet.cellData))
      for (const cell of Object.values(cols)) {
        if ((cell.v === undefined || cell.v === '') && !cell.f) continue;
        stats.cellsWithData++;
        if (cell.f) stats.formulas++;
        if (typeof cell.v === 'number') stats.numbers++;
        if (typeof cell.v === 'boolean') stats.booleans++;
        if (typeof cell.v === 'string') {
          stats.textCells++;
          if (/^#(DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|VALUE!|GETTING_DATA)$/.test(cell.v))
            stats.errors++;
          stats.words += cell.v.split(/\s+/).filter(Boolean).length;
        }
      }
  }
  return stats;
}
