import type {
  SheetCalculation,
  SheetScenario,
  SheetViewMode,
  SheetWorkbook,
} from '../../functions/sheet-model';

/** Signed-in user the Sheet panel gate needs. */
export interface SheetSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/** A saved workbook row as the server returns it (sheet router shape). */
export interface SheetWorkbookRow {
  id: number;
  name: string;
  workbook: SheetWorkbook;
  createdAt: string;
  updatedAt: string;
}

/** Saved-workbook list entry (no workbook payload). */
export interface SheetWorkbookSummary {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
}

/** Workbook template catalogue entry. */
export interface SheetTemplateSummary {
  id: string;
  name: string;
  description: string;
}

/** Import result: saved row id, or null when the import was not saved. */
export interface SheetImportedWorkbook {
  id: number | null;
  name: string;
  workbook: SheetWorkbook;
}

/** One server-computed formula cell (calculate). */
export interface SheetComputedCell {
  sheet: string;
  ref: string;
  value: unknown;
  error?: string | undefined;
}

/** Formula-auditing row (trace precedents/dependents, watch window). */
export interface SheetAuditRow {
  sheet: string;
  ref: string;
  formula?: string | null;
  value: string | number | boolean | null;
  error?: string;
  level?: number;
}

/** Calculation status the Calculation section renders. */
export interface SheetCalculationStatus {
  formulaCells: number;
  dirty: unknown[];
  volatile: string[];
  circular: string[];
  externalLinks: string[];
  needsCalculation: boolean;
}

/** Recalculation stats the Calculation section renders. */
export interface SheetCalculationStats {
  calculated: number;
  changed: number;
  errors: { sheet: string; ref: string; error: string }[];
  volatile: number;
  skippedDataTables: number;
  circular: string[];
  iterations: number;
  converged: boolean;
  durationMs: number;
}

/** Forecast input (server ETS engine). */
export interface SheetForecastInput {
  timelineRange: string;
  valuesRange: string;
  horizon?: number | undefined;
  forecastStart?: number | undefined;
  confidenceLevel?: number | undefined;
  seasonality?: number | undefined;
  dataCompletion?: number | undefined;
  aggregation?: number | undefined;
  chartType?: 'line' | 'column' | undefined;
}

/** Forecast preview series the Forecast section renders. */
export interface SheetForecastPreview {
  timeline: number[];
  actual: (number | null)[];
  forecast: number[];
  lower: number[];
  upper: number[];
  seasonality: number;
  alpha: number;
  beta: number;
  gamma: number;
  mae: number;
  rmse: number;
  step: number;
}

/**
 * One server sheet procedure whose engine lives in this plugin: the
 * client registers the tRPC-backed call, and the input/output types
 * derive from the plugin function the server procedure delegates to
 * (`fn(input.workbook, input)`), so the host shape cannot drift from
 * the engine. `Output` overrides the derived return for procedures
 * that wrap the engine result.
 */
export type SheetWorkbookProcedure<
  Fn extends (workbook: SheetWorkbook, options: never) => unknown,
  Output = ReturnType<Fn>,
> = (input: { workbook: SheetWorkbook } & Parameters<Fn>[1]) => Promise<Output>;

/**
 * Server sheet API the panel syncs through: every procedure the panel
 * calls, named as in the sheet router. The client registers the
 * tRPC-backed implementation; the plugin never imports the client,
 * the auth client or the router type (multipackage dependency
 * direction). Procedures whose engines stay server-side (calculation,
 * audit, what-if, forecast, review, view) declare their input shape
 * here; review/view results are opaque to the panel, which dispatches
 * them through action records and renders what the sections return.
 */
export interface SheetApi {
  /** React Query key for the saved-workbook list (invalidation). */
  listQueryKey: readonly unknown[];
  /** React Query key for the template catalogue. */
  templatesQueryKey: readonly unknown[];
  accessibility: (input: { workbook: SheetWorkbook }) => Promise<{
    findings: ReturnType<
      typeof import('@dockflow/plugin-sheet/functions/check-accessibility').checkAccessibility
    >;
  }>;
  addChartSeries: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/add-chart-series').addChartSeries
  >;
  addComment: (input: {
    workbook: SheetWorkbook;
    sheetId: string;
    ref: string;
    author: string;
    text: string;
  }) => Promise<unknown>;
  addCustomView: (input: {
    workbook: SheetWorkbook;
    name: string;
    sheetId?: string | undefined;
    includePrintSettings?: boolean | undefined;
    includeHiddenRowsColsFilters?: boolean | undefined;
  }) => Promise<unknown>;
  addNote: (input: {
    workbook: SheetWorkbook;
    sheetId: string;
    ref: string;
    author: string;
    text: string;
    visible?: boolean | undefined;
  }) => Promise<unknown>;
  addWatch: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
    ref: string;
  }) => Promise<{ workbook: SheetWorkbook; watches: SheetAuditRow[] }>;
  applyCellStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-styles-apply-cell-style').applyCellStyle
  >;
  applyFilter: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/apply-filter').applyFilter
  >;
  applyMarginPreset: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/apply-margin-preset').applyMarginPreset
  >;
  applySheetView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  applySubtotals: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/apply-subtotals').applySubtotals
  >;
  applyTableStyle: SheetWorkbookProcedure<
    typeof import('../../functions/apply-table-style').applyTableStyle
  >;
  applyTheme: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/apply-theme').applyTheme
  >;
  arrangeWindows: (input: {
    workbook: SheetWorkbook;
    layout: 'tiled' | 'horizontal' | 'vertical' | 'cascade';
  }) => Promise<unknown>;
  autoFilter: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-auto-filter').setAutoFilter
  >;
  autoOutline: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/auto-outline').autoOutline
  >;
  autoSum: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/auto-sum').autoSum
  >;
  calculate: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ computed: SheetComputedCell[]; workbook: SheetWorkbook }>;
  calculateFull: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ workbook: SheetWorkbook; stats: SheetCalculationStats }>;
  calculateNow: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ workbook: SheetWorkbook; stats: SheetCalculationStats }>;
  calculateSheet: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
  }) => Promise<{ workbook: SheetWorkbook; stats: SheetCalculationStats }>;
  calculationStatus: (input: { workbook: SheetWorkbook }) => Promise<SheetCalculationStatus>;
  cellStyleCatalogue: (
    input: { workbook?: SheetWorkbook | undefined } | undefined,
  ) => Promise<
    ReturnType<
      typeof import('@dockflow/plugin-sheet/functions/sheet-cell-styles-cell-style-catalogue').cellStyleCatalogue
    >
  >;
  cellStyleFromSelection: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/cell-style-from-selection').cellStyleFromSelection
  >;
  chartData: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/chart-data').chartData
  >;
  clearFilter: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/clear-filter').clearFilter
  >;
  clearOutline: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/clear-outline').clearOutline
  >;
  clearRange: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/clear-range').clearRange
  >;
  columnWidth: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-column-width').setColumnWidth
  >;
  commentNavigation: (input: {
    workbook: SheetWorkbook;
    currentId?: string | undefined;
    direction: 'previous' | 'next';
  }) => Promise<unknown>;
  compatibility: (input: { workbook: SheetWorkbook }) => Promise<{
    findings: ReturnType<
      typeof import('@dockflow/plugin-sheet/functions/check-compatibility').checkCompatibility
    >;
  }>;
  consolidate: (input: {
    workbook: SheetWorkbook;
    function: 'sum' | 'average' | 'count' | 'max' | 'min' | 'product' | 'stdDev' | 'var';
    references: string[];
    destination: string;
    topRow?: boolean | undefined;
    leftColumn?: boolean | undefined;
    createLinks?: boolean | undefined;
  }) => Promise<{ workbook: SheetWorkbook; rows: number; columns: number }>;
  convertNotesToComments: (input: {
    workbook: SheetWorkbook;
    id?: string | undefined;
  }) => Promise<unknown>;
  convertTableToRange: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/convert-table-to-range').convertTableToRange
  >;
  copy: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/copy-cells').copyCells
  >;
  copyPageSetup: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/copy-page-setup').copyPageSetup
  >;
  setBackgroundPicture: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-background-picture').setBackgroundPicture
  >;
  copySheet: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/copy-sheet').copySheet
  >;
  create: (input: {
    name: string;
    workbook?: SheetWorkbook | undefined;
  }) => Promise<SheetWorkbookRow>;
  createChart: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/create-chart').createChart
  >;
  createForecastSheet: SheetWorkbookProcedure<
    (
      workbook: SheetWorkbook,
      input: SheetForecastInput,
    ) => { workbook: SheetWorkbook; sheetName: string; preview: SheetForecastPreview }
  >;
  createFromTemplate: (input: {
    templateId: string;
    name?: string | undefined;
  }) => Promise<SheetWorkbookRow>;
  createSheetView: (input: {
    workbook: SheetWorkbook;
    name: string;
    sheetId?: string | undefined;
    temporary?: boolean | undefined;
    createdBy?: string | undefined;
  }) => Promise<unknown>;
  createTable: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/create-table').createTable
  >;
  cut: SheetWorkbookProcedure<typeof import('@dockflow/plugin-sheet/functions/cut-cells').cutCells>;
  dataTable: (input: {
    workbook: SheetWorkbook;
    resultCell: string;
    destination: string;
    rowInputCell?: string | undefined;
    columnInputCell?: string | undefined;
    rowValues?: number[] | undefined;
    columnValues?: number[] | undefined;
  }) => Promise<{ workbook: SheetWorkbook; cells: number }>;
  delete: (input: { id: number }) => Promise<{ ok: boolean; trashed: boolean }>;
  deleteCellStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-styles-delete-cell-style').deleteCellStyle
  >;
  deleteCells: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/delete-cells').deleteCells
  >;
  deleteChart: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/delete-chart').deleteChart
  >;
  deleteColumns: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/delete-columns').deleteColumns
  >;
  deleteComment: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteCustomTheme: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/delete-custom-theme').deleteCustomTheme
  >;
  deleteCustomView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteNamedCellStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-cell-styles-delete-cell-style').deleteCellStyle
  >;
  deleteNote: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteRows: SheetWorkbookProcedure<typeof import('../../functions/delete-rows').deleteRows>;
  deleteScenario: (input: {
    workbook: SheetWorkbook;
    id: string;
  }) => Promise<{ workbook: SheetWorkbook }>;
  deleteSheet: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/delete-sheet').deleteSheet
  >;
  deleteSheetView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteTableStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/delete-table-style').deleteTableStyle
  >;
  detectHyperlinks: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/detect-hyperlinks').detectHyperlinks
  >;
  duplicate: (input: { id: number; name?: string | undefined }) => Promise<SheetWorkbookRow>;
  duplicateCellStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-styles-duplicate-cell-style').duplicateCellStyle
  >;
  duplicateNamedCellStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-cell-styles-duplicate-cell-style').duplicateCellStyle
  >;
  editNote: (input: {
    workbook: SheetWorkbook;
    id: string;
    text?: string | undefined;
    visible?: boolean | undefined;
    width?: number | undefined;
    height?: number | undefined;
  }) => Promise<unknown>;
  errorCheck: (input: { workbook: SheetWorkbook }) => Promise<{
    findings: { sheet: string; ref: string; kind: string; detail: string }[];
    circular: string[][];
  }>;
  evaluateFormulaSteps: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
    ref: string;
  }) => Promise<{ steps: { expression: string; value: unknown; error?: string }[] }>;
  evaluateRules: (input: { workbook: SheetWorkbook }) => Promise<{
    conditionalMatches: { sheet: string; ref: string; priority: number; style?: unknown }[];
    invalidCells: { sheet: string; ref: string }[];
  }>;
  exitSheetView: (input: {
    workbook: SheetWorkbook;
    keep?: boolean | undefined;
  }) => Promise<unknown>;
  exportDelimited: (input: {
    id?: number | undefined;
    workbook?: SheetWorkbook | undefined;
    delimiter?: ',' | '\t' | undefined;
    sheetName?: string | undefined;
  }) => Promise<{ name: string; text: string; bytes: number }>;
  exportTheme: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ fileName: string; dataBase64: string }>;
  exportXlsx: (input: {
    id?: number | undefined;
    workbook?: SheetWorkbook | undefined;
  }) => Promise<{ name: string; dataBase64: string; bytes: number }>;
  fill: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/fill-range').fillRange
  >;
  find: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/find-in-workbook').findInWorkbook,
    {
      hits: ReturnType<
        typeof import('@dockflow/plugin-sheet/functions/find-in-workbook').findInWorkbook
      >;
    }
  >;
  flashFill: (input: {
    examples: { source: string; filled: string }[];
    sources: string[];
  }) => Promise<{ values: (string | null)[]; pattern: string; matched: number }>;
  forecastPreview: SheetWorkbookProcedure<
    (workbook: SheetWorkbook, input: SheetForecastInput) => SheetForecastPreview
  >;
  format: SheetWorkbookProcedure<
    typeof import('../../functions/apply-cell-format').applyCellFormat
  >;
  freezePanes: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    kind: 'topRow' | 'firstColumn' | 'custom' | 'none';
    ref?: string | undefined;
  }) => Promise<unknown>;
  get: (input: { id: number }) => Promise<SheetWorkbookRow>;
  goTo: (input: { workbook: SheetWorkbook; target: string }) => Promise<{
    target: ReturnType<typeof import('@dockflow/plugin-sheet/functions/resolve-go-to').resolveGoTo>;
  }>;
  goToSpecial: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/go-to-special').goToSpecial
  >;
  goalSeek: (input: {
    workbook: SheetWorkbook;
    setCell: string;
    toValue: number;
    byChangingCell: string;
  }) => Promise<{ workbook: SheetWorkbook; found: boolean; changingValue: number }>;
  groupRange: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/group-range').groupRange
  >;
  importDelimited: (input: {
    name: string;
    text: string;
    delimiter?: ',' | '\t' | undefined;
    save?: boolean | undefined;
  }) => Promise<SheetImportedWorkbook>;
  importTheme: (input: {
    workbook: SheetWorkbook;
    dataBase64: string;
  }) => Promise<{ workbook: SheetWorkbook; imported: string }>;
  importXlsx: (input: {
    name: string;
    dataBase64: string;
    save?: boolean | undefined;
  }) => Promise<SheetImportedWorkbook>;
  insertCells: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/insert-cells').insertCells
  >;
  insertColumns: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/insert-columns').insertColumns
  >;
  insertRows: SheetWorkbookProcedure<typeof import('../../functions/insert-rows').insertRows>;
  insertSheet: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/insert-sheet').insertSheet
  >;
  insertSymbol: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/insert-symbol').insertSymbol
  >;
  inspect: (input: { workbook: SheetWorkbook }) => Promise<{
    findings: ReturnType<
      typeof import('@dockflow/plugin-sheet/functions/inspect-workbook').inspectWorkbook
    >;
  }>;
  keepSheetView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  list: () => Promise<SheetWorkbookSummary[]>;
  mergeCellStyles: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-styles-merge-cell-styles').mergeCellStyles
  >;
  mergeCells: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/merge-cells').mergeCells
  >;
  mergeNamedCellStyles: (input: {
    workbook: SheetWorkbook;
    source: SheetWorkbook;
    onConflict?: 'skip' | 'overwrite' | 'rename' | undefined;
  }) => Promise<
    ReturnType<
      typeof import('@dockflow/plugin-sheet/functions/sheet-cell-styles-merge-cell-styles').mergeCellStyles
    >
  >;
  moveSheet: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/move-sheet').moveSheet
  >;
  navigationPane: (input: { workbook: SheetWorkbook }) => Promise<unknown>;
  newWindow: (input: { workbook: SheetWorkbook; sheetId?: string | undefined }) => Promise<unknown>;
  numberFormatPreview: (input: { value: number | string; pattern: string }) => Promise<{
    preview: ReturnType<
      typeof import('@dockflow/plugin-sheet/functions/preview-number-format').previewNumberFormat
    >;
  }>;
  pageBreakPreview: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
  }) => Promise<unknown>;
  paste: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/paste-cells').pasteCells
  >;
  recommendedCharts: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/recommended-charts').recommendedCharts
  >;
  removeChartSeries: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/remove-chart-series').removeChartSeries
  >;
  removeDuplicates: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/remove-duplicates').removeDuplicates
  >;
  removeHyperlinks: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/remove-hyperlinks').removeHyperlinks
  >;
  removePersonalInfo: (input: { workbook: SheetWorkbook }) => Promise<{
    workbook: ReturnType<
      typeof import('@dockflow/plugin-sheet/functions/remove-personal-info').removePersonalInfo
    >;
  }>;
  removeSplit: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
  }) => Promise<unknown>;
  removeSubtotals: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/remove-subtotals').removeSubtotals
  >;
  removeTableDuplicates: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/remove-table-duplicates').removeTableDuplicates
  >;
  removeWatch: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
    ref: string;
  }) => Promise<{ workbook: SheetWorkbook; watches: SheetAuditRow[] }>;
  renameSheet: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/rename-sheet').renameSheet
  >;
  renameTable: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/rename-table').renameTable
  >;
  replace: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/replace-in-workbook').replaceInWorkbook
  >;
  replyComment: (input: {
    workbook: SheetWorkbook;
    id: string;
    author: string;
    text: string;
  }) => Promise<unknown>;
  resetPageBreaks: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/reset-page-breaks').resetPageBreaks
  >;
  resetWindowPosition: (input: { workbook: SheetWorkbook }) => Promise<unknown>;
  resizeTable: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/resize-table').resizeTable
  >;
  resolveHyperlink: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/resolve-hyperlink').resolveHyperlink
  >;
  reviewAccessibility: (input: { workbook: SheetWorkbook }) => Promise<unknown>;
  rowHeight: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-row-height').setRowHeight
  >;
  saveAs: (input: {
    id?: number | undefined;
    workbook?: SheetWorkbook | undefined;
    name: string;
  }) => Promise<SheetWorkbookRow>;
  saveCustomTheme: SheetWorkbookProcedure<
    typeof import('@dockflow/lib/save-custom-theme').saveCustomTheme
  >;
  scenarioSummary: (input: {
    workbook: SheetWorkbook;
    resultCells: string[];
  }) => Promise<{ workbook: SheetWorkbook; sheetName: string }>;
  selectionSummary: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    selection: string;
  }) => Promise<unknown>;
  series: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/series-fill').seriesFill
  >;
  setCalculatedColumn: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/set-calculated-column').setCalculatedColumn
  >;
  setCalculationSettings: (input: {
    workbook: SheetWorkbook;
    patch: Partial<SheetCalculation>;
  }) => Promise<{ workbook: SheetWorkbook; settings: SheetCalculation }>;
  setCommentResolved: (input: {
    workbook: SheetWorkbook;
    id: string;
    resolved: boolean;
  }) => Promise<unknown>;
  setFinal: (input: { id: number; final: boolean }) => Promise<SheetWorkbookRow>;
  setGroupCollapsed: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-group-collapsed').setGroupCollapsed
  >;
  setHeaderFooter: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-header-footer').setHeaderFooter
  >;
  setHidden: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-hidden').setHidden
  >;
  setHyperlink: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-hyperlink').setHyperlink
  >;
  setOutlineSettings: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-outline-settings').setOutlineSettings
  >;
  setPageBreak: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-page-break').setPageBreak
  >;
  setPageSetup: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-page-setup').setPageSetup
  >;
  setPrintArea: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-print-area').setPrintArea
  >;
  setPrintTitles: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-print-titles').setPrintTitles
  >;
  setReviewSettings: (input: {
    workbook: SheetWorkbook;
    showComments?: boolean | undefined;
    showNotes?: boolean | undefined;
    showIndicators?: boolean | undefined;
  }) => Promise<unknown>;
  setShowFormulas: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
    show: boolean;
  }) => Promise<{ workbook: SheetWorkbook }>;
  setSideBySide: (input: {
    workbook: SheetWorkbook;
    enabled: boolean;
    synchronousScrolling?: boolean | undefined;
  }) => Promise<unknown>;
  setTableOptions: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/set-table-options').setTableOptions
  >;
  setTableTotal: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-tables/set-table-total').setTableTotal
  >;
  setThemeColors: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-theme-colors').setThemeColors
  >;
  setThemeEffects: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-theme-effects').setThemeEffects
  >;
  setThemeFonts: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-theme-fonts').setThemeFonts
  >;
  setViewMode: (input: {
    workbook: SheetWorkbook;
    mode: SheetViewMode;
    sheetId?: string | undefined;
    selection?: string | undefined;
  }) => Promise<unknown>;
  setViewToggles: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    showRuler?: boolean | undefined;
    showFormulaBar?: boolean | undefined;
    showNavigationPane?: boolean | undefined;
    showGridLines?: boolean | undefined;
    showHeadings?: boolean | undefined;
    fullScreen?: boolean | undefined;
    focusCell?: boolean | undefined;
    focusCellColor?: string | undefined;
  }) => Promise<unknown>;
  setWindowHidden: (input: {
    workbook: SheetWorkbook;
    id: string;
    hidden: boolean;
  }) => Promise<unknown>;
  setZoom: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    zoom: number;
  }) => Promise<unknown>;
  sheetHidden: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-sheet-hidden').setSheetHidden
  >;
  sheetTabColor: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/set-sheet-tab-color').setSheetTabColor
  >;
  showCustomView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  showOutlineLevel: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/show-outline-level').showOutlineLevel
  >;
  showScenario: (input: {
    workbook: SheetWorkbook;
    id: string;
  }) => Promise<{ workbook: SheetWorkbook }>;
  sort: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sort-range').sortRange
  >;
  splitWindow: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    ref: string;
  }) => Promise<unknown>;
  switchChartRowColumn: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/switch-chart-row-column').switchChartRowColumn
  >;
  switchWindow: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  templates: () => Promise<SheetTemplateSummary[]>;
  textToColumns: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/text-to-columns').textToColumns
  >;
  traceDependents: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
    ref: string;
    levels?: number | undefined;
  }) => Promise<{ dependents: SheetAuditRow[] }>;
  tracePrecedents: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
    ref: string;
    levels?: number | undefined;
  }) => Promise<{ precedents: SheetAuditRow[] }>;
  ungroupRange: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/ungroup-range').ungroupRange
  >;
  unmergeCells: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/unmerge-cells').unmergeCells
  >;
  update: (input: {
    id: number;
    name?: string | undefined;
    workbook?: SheetWorkbook | undefined;
    baseUpdatedAt?: string | undefined;
  }) => Promise<SheetWorkbookRow>;
  updateChart: SheetWorkbookProcedure<
    typeof import('../../functions/sheet-charts/update-chart').updateChart
  >;
  upsertCellStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-styles-upsert-cell-style').upsertCellStyle
  >;
  upsertNamedCellStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/sheet-cell-styles-upsert-cell-style').upsertCellStyle
  >;
  upsertScenario: (input: {
    workbook: SheetWorkbook;
    scenario: SheetScenario;
  }) => Promise<{ workbook: SheetWorkbook }>;
  upsertTableStyle: SheetWorkbookProcedure<
    typeof import('@dockflow/plugin-sheet/functions/upsert-table-style').upsertTableStyle
  >;
  workbookStatistics: (input: { workbook: SheetWorkbook }) => Promise<unknown>;
  zoomToSelection: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    selection: string;
    viewportWidth: number;
    viewportHeight: number;
  }) => Promise<unknown>;
}

/**
 * The client shell's half of the Sheet panel, registered by the client
 * before the panel loads (store/register-sheet-host): session and the
 * server sheet API. Every member has a signed-out/local-only default,
 * so the panel degrades before/without registration.
 */
export interface SheetHost {
  useSession: () => { data: SheetSession | null | undefined; isPending: boolean };
  useSheetApi: () => SheetApi;
}
