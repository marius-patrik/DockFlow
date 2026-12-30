import type * as cellStyles from '../../functions/sheet-cell-styles';
import type * as charts from '../../functions/sheet-charts';
import type * as clipboard from '../../functions/sheet-clipboard';
import type * as findReplace from '../../functions/sheet-find-replace';
import type * as format from '../../functions/sheet-format';
import type * as links from '../../functions/sheet-links';
import type {
  SheetCalculation,
  SheetScenario,
  SheetViewMode,
  SheetWorkbook,
} from '../../functions/sheet-model';
import type * as outline from '../../functions/sheet-outline';
import type * as pageSetup from '../../functions/sheet-page-setup';
import type * as sortFilter from '../../functions/sheet-sort-filter';
import type * as structure from '../../functions/sheet-structure';
import type * as styles from '../../functions/sheet-styles';
import type * as symbols from '../../functions/sheet-symbols';
import type * as tables from '../../functions/sheet-tables';
import type * as themes from '../../functions/sheet-themes';
import type * as workbookFile from '../../functions/sheet-workbook-file';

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
  accessibility: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ findings: ReturnType<typeof workbookFile.checkAccessibility> }>;
  addChartSeries: SheetWorkbookProcedure<typeof charts.addChartSeries>;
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
  applyCellStyle: SheetWorkbookProcedure<typeof styles.applyCellStyle>;
  applyFilter: SheetWorkbookProcedure<typeof sortFilter.applyFilter>;
  applyMarginPreset: SheetWorkbookProcedure<typeof pageSetup.applyMarginPreset>;
  applySheetView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  applySubtotals: SheetWorkbookProcedure<typeof outline.applySubtotals>;
  applyTableStyle: SheetWorkbookProcedure<typeof styles.applyTableStyle>;
  applyTheme: SheetWorkbookProcedure<typeof themes.applyTheme>;
  arrangeWindows: (input: {
    workbook: SheetWorkbook;
    layout: 'tiled' | 'horizontal' | 'vertical' | 'cascade';
  }) => Promise<unknown>;
  autoFilter: SheetWorkbookProcedure<typeof sortFilter.setAutoFilter>;
  autoOutline: SheetWorkbookProcedure<typeof outline.autoOutline>;
  autoSum: SheetWorkbookProcedure<typeof clipboard.autoSum>;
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
  ) => Promise<ReturnType<typeof cellStyles.cellStyleCatalogue>>;
  cellStyleFromSelection: SheetWorkbookProcedure<typeof cellStyles.cellStyleFromSelection>;
  chartData: SheetWorkbookProcedure<typeof charts.chartData>;
  clearFilter: SheetWorkbookProcedure<typeof sortFilter.clearFilter>;
  clearOutline: SheetWorkbookProcedure<typeof outline.clearOutline>;
  clearRange: SheetWorkbookProcedure<typeof structure.clearRange>;
  columnWidth: SheetWorkbookProcedure<typeof structure.setColumnWidth>;
  commentNavigation: (input: {
    workbook: SheetWorkbook;
    currentId?: string | undefined;
    direction: 'previous' | 'next';
  }) => Promise<unknown>;
  compatibility: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ findings: ReturnType<typeof workbookFile.checkCompatibility> }>;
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
  convertTableToRange: SheetWorkbookProcedure<typeof tables.convertTableToRange>;
  copy: SheetWorkbookProcedure<typeof clipboard.copyCells>;
  copyPageSetup: SheetWorkbookProcedure<typeof pageSetup.copyPageSetup>;
  setBackgroundPicture: SheetWorkbookProcedure<typeof pageSetup.setBackgroundPicture>;
  copySheet: SheetWorkbookProcedure<typeof structure.copySheet>;
  create: (input: {
    name: string;
    workbook?: SheetWorkbook | undefined;
  }) => Promise<SheetWorkbookRow>;
  createChart: SheetWorkbookProcedure<typeof charts.createChart>;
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
  createTable: SheetWorkbookProcedure<typeof tables.createTable>;
  cut: SheetWorkbookProcedure<typeof clipboard.cutCells>;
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
  deleteCellStyle: SheetWorkbookProcedure<typeof styles.deleteCellStyle>;
  deleteCells: SheetWorkbookProcedure<typeof structure.deleteCells>;
  deleteChart: SheetWorkbookProcedure<typeof charts.deleteChart>;
  deleteColumns: SheetWorkbookProcedure<typeof structure.deleteColumns>;
  deleteComment: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteCustomTheme: SheetWorkbookProcedure<typeof themes.deleteCustomTheme>;
  deleteCustomView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteNamedCellStyle: SheetWorkbookProcedure<typeof cellStyles.deleteCellStyle>;
  deleteNote: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteRows: SheetWorkbookProcedure<typeof structure.deleteRows>;
  deleteScenario: (input: {
    workbook: SheetWorkbook;
    id: string;
  }) => Promise<{ workbook: SheetWorkbook }>;
  deleteSheet: SheetWorkbookProcedure<typeof structure.deleteSheet>;
  deleteSheetView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  deleteTableStyle: SheetWorkbookProcedure<typeof styles.deleteTableStyle>;
  detectHyperlinks: SheetWorkbookProcedure<typeof links.detectHyperlinks>;
  duplicate: (input: { id: number; name?: string | undefined }) => Promise<SheetWorkbookRow>;
  duplicateCellStyle: SheetWorkbookProcedure<typeof styles.duplicateCellStyle>;
  duplicateNamedCellStyle: SheetWorkbookProcedure<typeof cellStyles.duplicateCellStyle>;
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
  fill: SheetWorkbookProcedure<typeof clipboard.fillRange>;
  find: SheetWorkbookProcedure<
    typeof findReplace.findInWorkbook,
    { hits: ReturnType<typeof findReplace.findInWorkbook> }
  >;
  flashFill: (input: {
    examples: { source: string; filled: string }[];
    sources: string[];
  }) => Promise<{ values: (string | null)[]; pattern: string; matched: number }>;
  forecastPreview: SheetWorkbookProcedure<
    (workbook: SheetWorkbook, input: SheetForecastInput) => SheetForecastPreview
  >;
  format: SheetWorkbookProcedure<typeof format.applyCellFormat>;
  freezePanes: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    kind: 'topRow' | 'firstColumn' | 'custom' | 'none';
    ref?: string | undefined;
  }) => Promise<unknown>;
  get: (input: { id: number }) => Promise<SheetWorkbookRow>;
  goTo: (input: {
    workbook: SheetWorkbook;
    target: string;
  }) => Promise<{ target: ReturnType<typeof findReplace.resolveGoTo> }>;
  goToSpecial: SheetWorkbookProcedure<typeof findReplace.goToSpecial>;
  goalSeek: (input: {
    workbook: SheetWorkbook;
    setCell: string;
    toValue: number;
    byChangingCell: string;
  }) => Promise<{ workbook: SheetWorkbook; found: boolean; changingValue: number }>;
  groupRange: SheetWorkbookProcedure<typeof outline.groupRange>;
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
  insertCells: SheetWorkbookProcedure<typeof structure.insertCells>;
  insertColumns: SheetWorkbookProcedure<typeof structure.insertColumns>;
  insertRows: SheetWorkbookProcedure<typeof structure.insertRows>;
  insertSheet: SheetWorkbookProcedure<typeof structure.insertSheet>;
  insertSymbol: SheetWorkbookProcedure<typeof symbols.insertSymbol>;
  inspect: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ findings: ReturnType<typeof workbookFile.inspectWorkbook> }>;
  keepSheetView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  list: () => Promise<SheetWorkbookSummary[]>;
  mergeCellStyles: SheetWorkbookProcedure<typeof styles.mergeCellStyles>;
  mergeCells: SheetWorkbookProcedure<typeof format.mergeCells>;
  mergeNamedCellStyles: (input: {
    workbook: SheetWorkbook;
    source: SheetWorkbook;
    onConflict?: 'skip' | 'overwrite' | 'rename' | undefined;
  }) => Promise<ReturnType<typeof cellStyles.mergeCellStyles>>;
  moveSheet: SheetWorkbookProcedure<typeof structure.moveSheet>;
  navigationPane: (input: { workbook: SheetWorkbook }) => Promise<unknown>;
  newWindow: (input: { workbook: SheetWorkbook; sheetId?: string | undefined }) => Promise<unknown>;
  numberFormatPreview: (input: {
    value: number | string;
    pattern: string;
  }) => Promise<{ preview: ReturnType<typeof format.previewNumberFormat> }>;
  pageBreakPreview: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
  }) => Promise<unknown>;
  paste: SheetWorkbookProcedure<typeof clipboard.pasteCells>;
  recommendedCharts: SheetWorkbookProcedure<typeof charts.recommendedCharts>;
  removeChartSeries: SheetWorkbookProcedure<typeof charts.removeChartSeries>;
  removeDuplicates: SheetWorkbookProcedure<typeof sortFilter.removeDuplicates>;
  removeHyperlinks: SheetWorkbookProcedure<typeof links.removeHyperlinks>;
  removePersonalInfo: (input: {
    workbook: SheetWorkbook;
  }) => Promise<{ workbook: ReturnType<typeof workbookFile.removePersonalInfo> }>;
  removeSplit: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
  }) => Promise<unknown>;
  removeSubtotals: SheetWorkbookProcedure<typeof outline.removeSubtotals>;
  removeTableDuplicates: SheetWorkbookProcedure<typeof tables.removeTableDuplicates>;
  removeWatch: (input: {
    workbook: SheetWorkbook;
    sheetName?: string | undefined;
    ref: string;
  }) => Promise<{ workbook: SheetWorkbook; watches: SheetAuditRow[] }>;
  renameSheet: SheetWorkbookProcedure<typeof structure.renameSheet>;
  renameTable: SheetWorkbookProcedure<typeof tables.renameTable>;
  replace: SheetWorkbookProcedure<typeof findReplace.replaceInWorkbook>;
  replyComment: (input: {
    workbook: SheetWorkbook;
    id: string;
    author: string;
    text: string;
  }) => Promise<unknown>;
  resetPageBreaks: SheetWorkbookProcedure<typeof pageSetup.resetPageBreaks>;
  resetWindowPosition: (input: { workbook: SheetWorkbook }) => Promise<unknown>;
  resizeTable: SheetWorkbookProcedure<typeof tables.resizeTable>;
  resolveHyperlink: SheetWorkbookProcedure<typeof links.resolveHyperlink>;
  reviewAccessibility: (input: { workbook: SheetWorkbook }) => Promise<unknown>;
  rowHeight: SheetWorkbookProcedure<typeof structure.setRowHeight>;
  saveAs: (input: {
    id?: number | undefined;
    workbook?: SheetWorkbook | undefined;
    name: string;
  }) => Promise<SheetWorkbookRow>;
  saveCustomTheme: SheetWorkbookProcedure<typeof themes.saveCustomTheme>;
  scenarioSummary: (input: {
    workbook: SheetWorkbook;
    resultCells: string[];
  }) => Promise<{ workbook: SheetWorkbook; sheetName: string }>;
  selectionSummary: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    selection: string;
  }) => Promise<unknown>;
  series: SheetWorkbookProcedure<typeof clipboard.seriesFill>;
  setCalculatedColumn: SheetWorkbookProcedure<typeof tables.setCalculatedColumn>;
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
  setGroupCollapsed: SheetWorkbookProcedure<typeof outline.setGroupCollapsed>;
  setHeaderFooter: SheetWorkbookProcedure<typeof pageSetup.setHeaderFooter>;
  setHidden: SheetWorkbookProcedure<typeof structure.setHidden>;
  setHyperlink: SheetWorkbookProcedure<typeof links.setHyperlink>;
  setOutlineSettings: SheetWorkbookProcedure<typeof outline.setOutlineSettings>;
  setPageBreak: SheetWorkbookProcedure<typeof pageSetup.setPageBreak>;
  setPageSetup: SheetWorkbookProcedure<typeof pageSetup.setPageSetup>;
  setPrintArea: SheetWorkbookProcedure<typeof pageSetup.setPrintArea>;
  setPrintTitles: SheetWorkbookProcedure<typeof pageSetup.setPrintTitles>;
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
  setTableOptions: SheetWorkbookProcedure<typeof tables.setTableOptions>;
  setTableTotal: SheetWorkbookProcedure<typeof tables.setTableTotal>;
  setThemeColors: SheetWorkbookProcedure<typeof themes.setThemeColors>;
  setThemeEffects: SheetWorkbookProcedure<typeof themes.setThemeEffects>;
  setThemeFonts: SheetWorkbookProcedure<typeof themes.setThemeFonts>;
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
  sheetHidden: SheetWorkbookProcedure<typeof structure.setSheetHidden>;
  sheetTabColor: SheetWorkbookProcedure<typeof structure.setSheetTabColor>;
  showCustomView: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  showOutlineLevel: SheetWorkbookProcedure<typeof outline.showOutlineLevel>;
  showScenario: (input: {
    workbook: SheetWorkbook;
    id: string;
  }) => Promise<{ workbook: SheetWorkbook }>;
  sort: SheetWorkbookProcedure<typeof sortFilter.sortRange>;
  splitWindow: (input: {
    workbook: SheetWorkbook;
    sheetId?: string | undefined;
    ref: string;
  }) => Promise<unknown>;
  switchChartRowColumn: SheetWorkbookProcedure<typeof charts.switchChartRowColumn>;
  switchWindow: (input: { workbook: SheetWorkbook; id: string }) => Promise<unknown>;
  templates: () => Promise<SheetTemplateSummary[]>;
  textToColumns: SheetWorkbookProcedure<typeof sortFilter.textToColumns>;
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
  ungroupRange: SheetWorkbookProcedure<typeof outline.ungroupRange>;
  unmergeCells: SheetWorkbookProcedure<typeof format.unmergeCells>;
  update: (input: {
    id: number;
    name?: string | undefined;
    workbook?: SheetWorkbook | undefined;
    baseUpdatedAt?: string | undefined;
  }) => Promise<SheetWorkbookRow>;
  updateChart: SheetWorkbookProcedure<typeof charts.updateChart>;
  upsertCellStyle: SheetWorkbookProcedure<typeof styles.upsertCellStyle>;
  upsertNamedCellStyle: SheetWorkbookProcedure<typeof cellStyles.upsertCellStyle>;
  upsertScenario: (input: {
    workbook: SheetWorkbook;
    scenario: SheetScenario;
  }) => Promise<{ workbook: SheetWorkbook }>;
  upsertTableStyle: SheetWorkbookProcedure<typeof styles.upsertTableStyle>;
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
