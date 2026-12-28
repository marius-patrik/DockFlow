import { describe, expect, test } from 'bun:test';
import { blankWorkbook } from '../../src/lib/sheet-model';
import { sheetRouter } from '../../src/server/sheet';
import { assertXlsxPath } from '../../src/server/sheet/assert-xlsx-path';
import { resolveWorkbookInput } from '../../src/server/sheet/resolve-workbook-input';
import { nameInput } from '../../src/server/sheet/sheet-inputs';
import { workbookToClient } from '../../src/server/sheet/workbook-to-client';

describe('sheet helpers', () => {
  test('router procedure names and order are unchanged', () => {
    expect(Object.keys(sheetRouter._def.procedures)).toEqual([
      'list',
      'get',
      'create',
      'update',
      'delete',
      'calculate',
      'importXlsx',
      'exportXlsx',
      'duplicate',
      'templates',
      'createFromTemplate',
      'statistics',
      'importDelimited',
      'exportDelimited',
      'evaluateRules',
      'functionCatalogue',
      'find',
      'replace',
      'goTo',
      'goToSpecial',
      'sort',
      'autoFilter',
      'applyFilter',
      'clearFilter',
      'filterValues',
      'advancedFilter',
      'removeDuplicates',
      'textToColumns',
      'copy',
      'paste',
      'cut',
      'fill',
      'series',
      'autoSum',
      'insertCells',
      'deleteCells',
      'insertRows',
      'deleteRows',
      'insertColumns',
      'deleteColumns',
      'clearRange',
      'rowHeight',
      'columnWidth',
      'setHidden',
      'insertSheet',
      'deleteSheet',
      'renameSheet',
      'moveSheet',
      'copySheet',
      'sheetTabColor',
      'sheetHidden',
      'format',
      'mergeCells',
      'unmergeCells',
      'formatCatalogue',
      'numberFormatPreview',
      'cellStyles',
      'applyCellStyle',
      'upsertCellStyle',
      'duplicateCellStyle',
      'deleteCellStyle',
      'mergeCellStyles',
      'tableStyles',
      'applyTableStyle',
      'upsertTableStyle',
      'deleteTableStyle',
      'cellStyleCatalogue',
      'cellStyleFromSelection',
      'tables',
      'createTable',
      'renameTable',
      'resizeTable',
      'convertTableToRange',
      'setTableOptions',
      'setTableTotal',
      'setCalculatedColumn',
      'removeTableDuplicates',
      'outline',
      'groupRange',
      'ungroupRange',
      'setGroupCollapsed',
      'showOutlineLevel',
      'setOutlineSettings',
      'autoOutline',
      'clearOutline',
      'applySubtotals',
      'removeSubtotals',
      'hyperlinks',
      'setHyperlink',
      'removeHyperlinks',
      'resolveHyperlink',
      'detectHyperlinks',
      'symbols',
      'insertSymbol',
      'pageSetup',
      'setPageSetup',
      'applyMarginPreset',
      'setPrintArea',
      'setPrintTitles',
      'setPageBreak',
      'resetPageBreaks',
      'setHeaderFooter',
      'renderHeaderFooter',
      'copyPageSetup',
      'theme',
      'applyTheme',
      'setThemeColors',
      'setThemeFonts',
      'setThemeEffects',
      'saveCustomTheme',
      'deleteCustomTheme',
      'exportTheme',
      'importTheme',
      'tracePrecedents',
      'traceDependents',
      'errorCheck',
      'evaluateFormulaSteps',
      'watches',
      'addWatch',
      'removeWatch',
      'setShowFormulas',
      'calculationSettings',
      'setCalculationSettings',
      'calculationStatus',
      'calculateNow',
      'calculateSheet',
      'calculateFull',
      'inspect',
      'accessibility',
      'compatibility',
      'removePersonalInfo',
      'setFinal',
      'saveAs',
      'openFile',
      'saveFile',
    ]);
  });

  test('assertXlsxPath accepts .xlsx case-insensitively and refuses others', () => {
    expect(() => assertXlsxPath('books/budget.xlsx')).not.toThrow();
    expect(() => assertXlsxPath('books/budget.XLSX')).not.toThrow();
    expect(() => assertXlsxPath('books/budget.csv')).toThrow('Only .xlsx files are supported');
    expect(() => assertXlsxPath('books/budget.xlsx.bak')).toThrow('Only .xlsx files are supported');
  });

  test('workbookToClient serialises dates and parses the workbook', () => {
    const workbook = blankWorkbook('Budget');
    const client = workbookToClient({
      id: 7,
      userId: 'user-1',
      name: 'Budget',
      workbook,
      createdAt: new Date('2026-12-27T00:00:00Z'),
      updatedAt: new Date('2026-12-27T01:00:00Z'),
    });
    expect(client.id).toBe(7);
    expect(client.name).toBe('Budget');
    expect(client.workbook.name).toBe('Budget');
    expect(client.createdAt).toBe('2026-12-27T00:00:00.000Z');
    expect(client.updatedAt).toBe('2026-12-27T01:00:00.000Z');
  });

  test('resolveWorkbookInput returns an inline workbook and refuses neither', async () => {
    const workbook = blankWorkbook('Inline');
    expect(await resolveWorkbookInput('user-1', { workbook })).toBe(workbook);
    await expect(resolveWorkbookInput('user-1', {})).rejects.toThrow('id or workbook required');
  });

  test('nameInput trims and bounds workbook names', () => {
    expect(nameInput.parse('  Budget  ')).toBe('Budget');
    expect(() => nameInput.parse('   ')).toThrow();
    expect(() => nameInput.parse('x'.repeat(301))).toThrow();
  });
});
