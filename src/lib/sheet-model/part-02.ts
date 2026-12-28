/** Part 2 of 2 — split from ../sheet-model.ts; entry re-exports all parts. */
import { z } from 'zod';
import {
  sheetRangeSchema,
  sheetDefinedNameSchema,
  blankOutline,
  sheetPageSetupSchema,
  blankPageSetup,
  sheetWorksheetSchema,
  sheetWorkbookPropertiesSchema,
  sheetCustomPropertySchema,
  sheetCellStyleSchema,
  sheetTableStyleSchema,
  themeHex,
} from './part-01';

export const sheetThemeSchema = z.object({
  name: z.string().trim().min(1).max(255),
  colors: z.object({
    lt1: themeHex,
    dk1: themeHex,
    lt2: themeHex,
    dk2: themeHex,
    accent1: themeHex,
    accent2: themeHex,
    accent3: themeHex,
    accent4: themeHex,
    accent5: themeHex,
    accent6: themeHex,
    hlink: themeHex,
    folHlink: themeHex,
  }),
  majorFont: z.string().trim().min(1).max(128),
  minorFont: z.string().trim().min(1).max(128),
  effects: z.enum(['office', 'subtle', 'moderate', 'intense']).default('office'),
});
export type SheetTheme = z.infer<typeof sheetThemeSchema>;
export const officeTheme = (): SheetTheme => ({
  name: 'Office',
  colors: {
    lt1: '#ffffff',
    dk1: '#000000',
    lt2: '#e7e6e6',
    dk2: '#44546a',
    accent1: '#4472c4',
    accent2: '#ed7d31',
    accent3: '#a5a5a5',
    accent4: '#ffc000',
    accent5: '#5b9bd5',
    accent6: '#70ad47',
    hlink: '#0563c1',
    folHlink: '#954f72',
  },
  majorFont: 'Calibri Light',
  minorFont: 'Calibri',
  effects: 'office',
});

/** Watch Window entry (slice 18, docs/plans/sheet-audit.md). */
export const sheetWatchSchema = z.object({
  sheetId: z.string().min(1).max(128),
  ref: z.string().min(1).max(16),
});
export type SheetWatch = z.infer<typeof sheetWatchSchema>;

/** Chart object bound to cell ranges (slice 21, Forecast first). */
export const sheetChartSchema = z.object({
  id: z.string().min(1).max(128),
  kind: z.enum(['line', 'column']),
  title: z.string().max(255).default(''),
  categoryRange: z.string().max(512).optional(),
  altText: z.string().max(1024).optional(),
  series: z
    .array(z.object({ name: z.string().max(255), range: z.string().min(1).max(512) }))
    .max(255)
    .default([]),
});
export type SheetChart = z.infer<typeof sheetChartSchema>;

/** AutoFilter state: range plus per-column criteria (slice 8). */
export const sheetAutoFilterSchema = z.object({
  range: sheetRangeSchema,
  criteria: z
    .array(
      z.object({
        column: z.number().int().min(0),
        kind: z.enum([
          'values',
          'contains',
          'beginsWith',
          'endsWith',
          'equals',
          'notEquals',
          'greaterThan',
          'lessThan',
          'between',
          'top10',
          'aboveAverage',
          'belowAverage',
          'blanks',
          'nonBlanks',
          'cellColor',
        ]),
        values: z
          .array(z.union([z.string().max(512), z.number(), z.boolean()]))
          .max(1000)
          .default([]),
        value: z.union([z.string().max(512), z.number()]).optional(),
        value2: z.number().optional(),
      }),
    )
    .max(256)
    .default([]),
});
export type SheetAutoFilter = z.infer<typeof sheetAutoFilterSchema>;

/** Calculation options (slice 19, docs/plans/sheet-calculation.md). */
export const sheetCalculationSchema = z.object({
  /** Excel Formulas > Calculation Options. */
  mode: z.enum(['auto', 'autoExceptDataTables', 'manual']).default('auto'),
  /** Iterative calculation for circular references. */
  iterate: z.boolean().default(false),
  maxIterations: z.number().int().min(1).max(32767).default(100),
  maxChange: z.number().positive().max(1e9).default(0.001),
  /** Round results to the decimals the number format displays. */
  precisionAsDisplayed: z.boolean().default(false),
  /** 1904 date system (1,462-day epoch shift). */
  date1904: z.boolean().default(false),
  /** External-link update prompt behaviour on open. */
  externalLinkUpdate: z.enum(['auto', 'manual', 'never']).default('auto'),
  /** Force a full recalculation when the workbook loads. */
  fullCalcOnLoad: z.boolean().default(false),
});
export type SheetCalculation = z.infer<typeof sheetCalculationSchema>;
export const defaultCalculation = (): SheetCalculation => sheetCalculationSchema.parse({});

/** What-If scenario (slice 20, docs/plans/sheet-what-if.md). */
export const sheetScenarioSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(255),
  sheetId: z.string().min(1).max(128),
  comment: z.string().max(1024).optional(),
  /** Changing cells with the values this scenario applies (A1 refs). */
  changingCells: z
    .array(
      z.object({
        ref: z.string().min(1).max(16),
        value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
      }),
    )
    .min(1)
    .max(32),
  /** Result cells reported in the scenario summary (A1 refs). */
  resultCells: z.array(z.string().min(1).max(16)).max(32).default([]),
});
export type SheetScenario = z.infer<typeof sheetScenarioSchema>;

/** Threaded comment (slice 22, docs/plans/sheet-review.md). */
export const sheetCommentMessageSchema = z.object({
  id: z.string().min(1).max(128),
  author: z.string().min(1).max(255),
  text: z.string().min(1).max(8192),
  createdAt: z.string().max(64),
  mentions: z.array(z.string().max(255)).max(64).default([]),
});
export type SheetCommentMessage = z.infer<typeof sheetCommentMessageSchema>;
export const sheetCommentSchema = z.object({
  id: z.string().min(1).max(128),
  sheetId: z.string().min(1).max(128),
  ref: z.string().min(1).max(16),
  resolved: z.boolean().default(false),
  createdAt: z.string().max(64),
  messages: z.array(sheetCommentMessageSchema).min(1).max(1024),
});
export type SheetComment = z.infer<typeof sheetCommentSchema>;
/** Legacy note (slice 22). */
export const sheetNoteSchema = z.object({
  id: z.string().min(1).max(128),
  sheetId: z.string().min(1).max(128),
  ref: z.string().min(1).max(16),
  author: z.string().min(1).max(255),
  text: z.string().min(1).max(8192),
  visible: z.boolean().default(false),
  width: z.number().min(40).max(2000).default(192),
  height: z.number().min(24).max(2000).default(72),
});
export type SheetNote = z.infer<typeof sheetNoteSchema>;
export const sheetReviewSettingsSchema = z.object({
  showComments: z.boolean().default(true),
  showNotes: z.boolean().default(true),
  showIndicators: z.boolean().default(true),
});
export type SheetReviewSettings = z.infer<typeof sheetReviewSettingsSchema>;
export const defaultReviewSettings = (): SheetReviewSettings => sheetReviewSettingsSchema.parse({});

/** Workbook view mode (slice 23, docs/plans/sheet-view.md). */
export const sheetViewModeSchema = z.enum(['normal', 'pageBreakPreview', 'pageLayout']);
export type SheetViewMode = z.infer<typeof sheetViewModeSchema>;
export const zoomPercent = z.number().int().min(10).max(400);
export const sheetSplitSchema = z.object({
  xSplit: z.number().int().min(0).max(16_383),
  ySplit: z.number().int().min(0).max(1_048_575),
  topLeftRef: z.string().min(1).max(16),
});
export type SheetSplit = z.infer<typeof sheetSplitSchema>;
/** View > Show / Zoom / Focus Cell settings (slice 23). */
export const sheetViewSettingsSchema = z.object({
  mode: sheetViewModeSchema.default('normal'),
  activeSheetId: z.string().max(128).optional(),
  selection: z.string().min(1).max(64).default('A1'),
  showRuler: z.boolean().default(true),
  showFormulaBar: z.boolean().default(true),
  showNavigationPane: z.boolean().default(false),
  fullScreen: z.boolean().default(false),
  focusCell: z.boolean().default(false),
  focusCellColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#4472c4'),
  /** Per-sheet zoom percent (Excel stores zoom per sheet view). */
  zooms: z.record(z.string(), zoomPercent).default({}),
  /** Per-sheet split panes, distinct from freeze panes. */
  splits: z.record(z.string(), sheetSplitSchema).default({}),
  activeCustomViewId: z.string().max(128).optional(),
  activeSheetViewId: z.string().max(128).optional(),
  activeWindowId: z.string().max(128).optional(),
});
export type SheetViewSettings = z.infer<typeof sheetViewSettingsSchema>;
export const defaultViewSettings = (): SheetViewSettings => sheetViewSettingsSchema.parse({});
/** Custom View (slice 23): named view + optional print/hidden/filter state. */
export const sheetCustomViewSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().trim().min(1).max(255),
  sheetId: z.string().min(1).max(128),
  mode: sheetViewModeSchema.default('normal'),
  zoom: zoomPercent.default(100),
  selection: z.string().min(1).max(64).default('A1'),
  showGridLines: z.boolean().default(true),
  showHeadings: z.boolean().default(true),
  showFormulaBar: z.boolean().default(true),
  includePrintSettings: z.boolean().default(false),
  includeHiddenRowsColsFilters: z.boolean().default(false),
  pageSetup: sheetPageSetupSchema.optional(),
  hiddenRows: z.array(z.number().int().min(0)).max(100_000).default([]),
  hiddenColumns: z.array(z.number().int().min(0)).max(16_384).default([]),
  autoFilter: sheetAutoFilterSchema.optional(),
});
export type SheetCustomView = z.infer<typeof sheetCustomViewSchema>;
/** Sheet View (slice 23): per-user sort/filter view of one sheet. */
export const sheetSheetViewSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().trim().min(1).max(255),
  sheetId: z.string().min(1).max(128),
  temporary: z.boolean().default(false),
  zoom: zoomPercent.default(100),
  selection: z.string().min(1).max(64).default('A1'),
  autoFilter: sheetAutoFilterSchema.optional(),
  createdBy: z.string().max(255).optional(),
});
export type SheetSheetView = z.infer<typeof sheetSheetViewSchema>;
/** Workbook window (slice 23): New Window / Arrange All / Side by Side. */
export const sheetWorkbookWindowSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().min(1).max(300),
  sheetId: z.string().min(1).max(128),
  mode: sheetViewModeSchema.default('normal'),
  zoom: zoomPercent.default(100),
  hidden: z.boolean().default(false),
  /** Percent rect within the workspace. */
  x: z.number().min(0).max(100).default(0),
  y: z.number().min(0).max(100).default(0),
  width: z.number().min(1).max(100).default(100),
  height: z.number().min(1).max(100).default(100),
  sideBySide: z.boolean().default(false),
  synchronousScrolling: z.boolean().default(false),
});
export type SheetWorkbookWindow = z.infer<typeof sheetWorkbookWindowSchema>;
/** Legacy Save Workspace snapshot (slice 23). */
export const sheetWorkspaceSchema = z.object({
  view: sheetViewSettingsSchema,
  customViews: z.array(sheetCustomViewSchema).max(256),
  sheetViews: z.array(sheetSheetViewSchema).max(256),
  windows: z.array(sheetWorkbookWindowSchema).max(64),
});
export type SheetWorkspace = z.infer<typeof sheetWorkspaceSchema>;

export const sheetWorkbookSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(300),
  appVersion: z.string().max(32).default('1.7.0'),
  locale: z.string().max(32).default('enUS'),
  styles: z.record(z.string(), z.unknown()).default({}),
  sheetOrder: z.array(z.string()).min(1).max(256),
  sheets: z.record(z.string(), sheetWorksheetSchema),
  definedNames: z.array(sheetDefinedNameSchema).max(4096).default([]),
  properties: sheetWorkbookPropertiesSchema.default({}),
  customProperties: z.array(sheetCustomPropertySchema).max(256).default([]),
  /** Mark as Final: read-only final status (server rejects updates). */
  final: z.boolean().default(false),
  /** User custom sort-order lists (slice 8). */
  customLists: z
    .array(z.array(z.string().max(255)).min(1).max(256))
    .max(64)
    .default([]),
  /** Custom cell styles + built-in overrides (slice 12); materialised
   * named cell styles (slice 15) — built-ins live in the lib catalogue. */
  cellStyles: z.array(sheetCellStyleSchema).max(512).default([]),
  /** Custom table styles (slice 12). */
  tableStyles: z.array(sheetTableStyleSchema).max(256).default([]),
  /** Recently inserted symbols, most recent first (slice 15). */
  recentSymbols: z.array(z.string().min(1).max(16)).max(64).default([]),
  /** Workbook theme: colours, fonts, effects (slice 17). */
  theme: sheetThemeSchema.default(officeTheme),
  /** Saved custom themes (slice 17); .thmx export covers files. */
  customThemes: z.array(sheetThemeSchema).max(64).default([]),
  /** Watch Window cells (slice 18). */
  watches: z.array(sheetWatchSchema).max(256).default([]),
  /** Built-in cell styles deleted from this workbook's gallery (slice 15). */
  calculation: sheetCalculationSchema.default(defaultCalculation),
  scenarios: z.array(sheetScenarioSchema).max(256).default([]),
  comments: z.array(sheetCommentSchema).max(65536).default([]),
  notes: z.array(sheetNoteSchema).max(65536).default([]),
  review: sheetReviewSettingsSchema.default(defaultReviewSettings),
  view: sheetViewSettingsSchema.default(defaultViewSettings),
  customViews: z.array(sheetCustomViewSchema).max(256).default([]),
  sheetViews: z.array(sheetSheetViewSchema).max(256).default([]),
  windows: z.array(sheetWorkbookWindowSchema).max(64).default([]),
  deletedBuiltInCellStyles: z.array(z.string().max(255)).max(512).default([]),
  /** Cell -> named style, keyed by sheet id then "row,col" (slice 15). */
  cellStyleAssignments: z
    .record(z.string(), z.record(z.string().max(32), z.string().max(255)))
    .default({}),
});
export type SheetWorkbook = z.infer<typeof sheetWorkbookSchema>;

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
        dataValidations: [],
      },
    },
  };
}

/** A1 column letters to zero-based index (A=0). */
export function columnIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function columnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}
