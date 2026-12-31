import { blankOutline } from './blank-outline';
import { blankPageSetup } from './blank-page-setup';
import { defaultCalculation } from './default-calculation';
import { defaultReviewSettings } from './default-review-settings';
import { defaultViewSettings } from './default-view-settings';
import { officeTheme } from './office-theme';
import type { SheetWorkbook } from './workbook-schemas';

export function blankWorkbook(name = 'Untitled workbook'): SheetWorkbook {
  const sheetId = 'sheet-1';
  return {
    id: `workbook-${Date.now().toString(36)}`,
    name,
    appVersion: '1.7.0',
    locale: 'enUS',
    styles: {},
    sheetOrder: [sheetId],
    definedNames: [],
    properties: {},
    customProperties: [],
    final: false,
    customLists: [],
    cellStyles: [],
    tableStyles: [],
    recentSymbols: [],
    theme: officeTheme(),
    customThemes: [],
    watches: [],
    calculation: defaultCalculation(),
    scenarios: [],
    comments: [],
    notes: [],
    review: defaultReviewSettings(),
    view: { ...defaultViewSettings(), activeSheetId: sheetId, activeWindowId: 'window-1' },
    customViews: [],
    sheetViews: [],
    windows: [
      {
        id: 'window-1',
        title: `${name}:1`,
        sheetId,
        mode: 'normal',
        zoom: 100,
        hidden: false,
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        sideBySide: false,
        synchronousScrolling: false,
      },
    ],
    deletedBuiltInCellStyles: [],
    cellStyleAssignments: {},
    sheets: {
      [sheetId]: {
        id: sheetId,
        name: 'Sheet1',
        rowCount: 1000,
        columnCount: 26,
        cellData: {},
        mergeData: [],
        rowData: {},
        columnData: {},
        conditionalFormats: [],
        tables: [],
        outline: blankOutline(),
        hyperlinks: [],
        pageSetup: blankPageSetup(),
        showFormulas: false,
        charts: [],
        dataValidations: [],
      },
    },
  };
}
