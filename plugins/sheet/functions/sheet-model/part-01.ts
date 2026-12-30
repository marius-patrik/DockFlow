/** Part 1 of 2 — split from ../sheet-model.ts; entry re-exports all parts. */
import { z } from 'zod';

export const sheetCellSchema = z.object({
  v: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  /** Univer CellValueType: 1 string, 2 number, 3 boolean, 4 force-string. */
  t: z.number().int().optional(),
  f: z.string().max(8192).optional(),
  s: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
});
export type SheetCell = z.infer<typeof sheetCellSchema>;

export const sheetRangeSchema = z.object({
  startRow: z.number().int().min(0),
  startColumn: z.number().int().min(0),
  endRow: z.number().int().min(0),
  endColumn: z.number().int().min(0),
});
export const sheetConditionalFormatSchema = z.object({
  range: sheetRangeSchema,
  type: z.enum([
    'cellIs',
    'containsText',
    'duplicate',
    'unique',
    'top10',
    'aboveAverage',
    'expression',
  ]),
  operator: z
    .enum([
      'greaterThan',
      'lessThan',
      'between',
      'notBetween',
      'equal',
      'notEqual',
      'greaterThanOrEqual',
      'lessThanOrEqual',
    ])
    .optional(),
  formulae: z.array(z.string().max(512)).max(2).default([]),
  text: z.string().max(512).optional(),
  rank: z.number().int().min(1).max(1000).optional(),
  percent: z.boolean().optional(),
  bottom: z.boolean().optional(),
  aboveAverage: z.boolean().optional(),
  priority: z.number().int().min(1).default(1),
  stopIfTrue: z.boolean().optional(),
  style: z
    .object({
      bg: z.string().max(32).optional(),
      color: z.string().max(32).optional(),
      bold: z.boolean().optional(),
    })
    .default({}),
});
export const sheetDataValidationSchema = z.object({
  range: sheetRangeSchema,
  type: z.enum(['any', 'whole', 'decimal', 'list', 'date', 'time', 'textLength', 'custom']),
  operator: z
    .enum([
      'between',
      'notBetween',
      'equal',
      'notEqual',
      'greaterThan',
      'lessThan',
      'greaterThanOrEqual',
      'lessThanOrEqual',
    ])
    .optional(),
  formulae: z.array(z.string().max(2048)).max(2).default([]),
  allowBlank: z.boolean().default(true),
  showDropDown: z.boolean().optional(),
  promptTitle: z.string().max(255).optional(),
  prompt: z.string().max(1024).optional(),
  errorTitle: z.string().max(255).optional(),
  error: z.string().max(1024).optional(),
  errorStyle: z.enum(['stop', 'warning', 'information']).optional(),
});
export const sheetDefinedNameSchema = z.object({
  name: z.string().min(1).max(255),
  refersTo: z.string().min(1).max(2048),
  scopeSheetId: z.string().max(128).optional(),
  comment: z.string().max(1024).optional(),
  hidden: z.boolean().optional(),
});
/** Excel defined-name rules: letter/_/\\ start, no cell-ref-like names. */
export function isValidDefinedName(name: string): boolean {
  return (
    /^[A-Za-z_\\][A-Za-z0-9_.?\\]*$/.test(name) &&
    !/^\$?[A-Za-z]{1,3}\$?\d+$/.test(name) &&
    !/^[Rr][0-9]+[Cc][0-9]+$/.test(name) &&
    !/^(TRUE|FALSE)$/i.test(name)
  );
}
/** Bound Excel Table object (slice 13, .agents/notes/requirements/sheet-tables.md). */
export const sheetTableColumnSchema = z.object({
  name: z.string().min(1).max(255),
  totalFunction: z
    .enum(['none', 'average', 'count', 'countNums', 'max', 'min', 'sum', 'stdDev', 'var', 'custom'])
    .optional(),
  totalLabel: z.string().max(255).optional(),
  totalFormula: z.string().max(8192).optional(),
  calculatedFormula: z.string().max(8192).optional(),
});
export type SheetTableColumn = z.infer<typeof sheetTableColumnSchema>;

export const sheetTableSchema = z.object({
  id: z.string().min(1).max(128),
  /** Workbook-unique, defined-name rules; structured refs use it. */
  name: z.string().min(1).max(255),
  /** Whole table incl. header row and totals row when present. */
  range: sheetRangeSchema,
  headerRow: z.boolean().default(true),
  totalRow: z.boolean().default(false),
  /** Slice-12 gallery id (`medium-2`) or `custom:<name>`. */
  styleId: z.string().min(1).max(255).default('medium-2'),
  options: z
    .object({
      bandedRows: z.boolean().default(true),
      bandedColumns: z.boolean().default(false),
      firstColumn: z.boolean().default(false),
      lastColumn: z.boolean().default(false),
      filterButtons: z.boolean().default(true),
    })
    .default({
      bandedRows: true,
      bandedColumns: false,
      firstColumn: false,
      lastColumn: false,
      filterButtons: true,
    }),
  columns: z.array(sheetTableColumnSchema).min(1).max(16384),
});
export type SheetTable = z.infer<typeof sheetTableSchema>;

/** Outline/grouping state (slice 14, .agents/notes/requirements/sheet-outline.md). */
export const sheetOutlineSchema = z.object({
  summaryBelow: z.boolean().default(true),
  summaryRight: z.boolean().default(true),
  showSymbols: z.boolean().default(true),
  /** Row index -> outline level 1..7 (Excel cap). */
  rowLevels: z.record(z.string(), z.number().int().min(1).max(7)).default({}),
  columnLevels: z.record(z.string(), z.number().int().min(1).max(7)).default({}),
  /** Summary row/column indexes whose detail is collapsed. */
  collapsedRows: z.array(z.number().int().min(0)).max(100_000).default([]),
  collapsedColumns: z.array(z.number().int().min(0)).max(16_384).default([]),
  /** Manual page breaks: break before this row index. */
  rowBreaks: z.array(z.number().int().min(0)).max(100_000).default([]),
});
export type SheetOutline = z.infer<typeof sheetOutlineSchema>;
export const blankOutline = (): SheetOutline => ({
  summaryBelow: true,
  summaryRight: true,
  showSymbols: true,
  rowLevels: {},
  columnLevels: {},
  collapsedRows: [],
  collapsedColumns: [],
  rowBreaks: [],
});

/** Inserted hyperlink (slice 15, .agents/notes/requirements/sheet-links-symbols.md). */
export const sheetHyperlinkSchema = z.object({
  range: sheetRangeSchema,
  kind: z.enum(['web', 'email', 'file', 'place', 'newDocument']),
  /** Normalised target: URL, mailto:, path, Sheet!A1 or defined name. */
  target: z.string().min(1).max(2048),
  display: z.string().max(1024).optional(),
  /** Screen tip shown on hover (Excel tooltip). */
  tooltip: z.string().max(1024).optional(),
  /** External-workbook fragment: Sheet!A1 inside the target file. */
  location: z.string().max(512).optional(),
});
export type SheetHyperlink = z.infer<typeof sheetHyperlinkSchema>;
export type SheetHyperlinkKind = SheetHyperlink['kind'];

/** Paper sizes with Excel paper-size codes (slice 16). */
export const sheetPaperSizeSchema = z.enum([
  'letter',
  'tabloid',
  'legal',
  'statement',
  'executive',
  'a3',
  'a4',
  'a5',
  'b4',
  'b5',
  'envelope10',
  'envelopeDl',
  'envelopeC5',
  'envelopeMonarch',
]);
export type SheetPaperSize = z.infer<typeof sheetPaperSizeSchema>;

/** Page setup + scale to fit (slice 16, .agents/notes/requirements/sheet-page-setup.md). */
export const sheetPageSetupSchema = z.object({
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  paperSize: sheetPaperSizeSchema.default('letter'),
  /** Inches, Excel Page Setup > Margins. */
  margins: z
    .object({
      left: z.number().min(0).max(10).default(0.7),
      right: z.number().min(0).max(10).default(0.7),
      top: z.number().min(0).max(10).default(0.75),
      bottom: z.number().min(0).max(10).default(0.75),
      header: z.number().min(0).max(10).default(0.3),
      footer: z.number().min(0).max(10).default(0.3),
    })
    .default({ left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 }),
  /** True: fitToWidth/fitToHeight (0 = as many as needed); false: scale %. */
  fitToPage: z.boolean().default(false),
  scale: z.number().int().min(10).max(400).default(100),
  fitToWidth: z.number().int().min(0).max(1000).default(1),
  fitToHeight: z.number().int().min(0).max(1000).default(0),
  pageOrder: z.enum(['downThenOver', 'overThenDown']).default('downThenOver'),
  /** Absent = automatic (Excel "Auto"). */
  firstPageNumber: z.number().int().min(0).max(1_000_000).optional(),
  /** Empty = whole sheet; multiple ranges each print on their own page. */
  printArea: z.array(sheetRangeSchema).max(256).default([]),
  printTitles: z
    .object({
      rows: z
        .object({
          start: z.number().int().min(0).max(1_048_575),
          end: z.number().int().min(0).max(1_048_575),
        })
        .optional(),
      columns: z
        .object({
          start: z.number().int().min(0).max(16_383),
          end: z.number().int().min(0).max(16_383),
        })
        .optional(),
    })
    .default({}),
  /** Manual column breaks: break before this 0-based column index. */
  columnBreaks: z.array(z.number().int().min(0).max(16_383)).max(16_384).default([]),
  headerFooter: z
    .object({
      oddHeader: z.string().max(1024).default(''),
      oddFooter: z.string().max(1024).default(''),
      evenHeader: z.string().max(1024).default(''),
      evenFooter: z.string().max(1024).default(''),
      firstHeader: z.string().max(1024).default(''),
      firstFooter: z.string().max(1024).default(''),
      differentFirst: z.boolean().default(false),
      differentOddEven: z.boolean().default(false),
      scaleWithDoc: z.boolean().default(true),
      alignWithMargins: z.boolean().default(true),
    })
    .default({
      oddHeader: '',
      oddFooter: '',
      evenHeader: '',
      evenFooter: '',
      firstHeader: '',
      firstFooter: '',
      differentFirst: false,
      differentOddEven: false,
      scaleWithDoc: true,
      alignWithMargins: true,
    }),
  printGridlines: z.boolean().default(false),
  printHeadings: z.boolean().default(false),
  blackAndWhite: z.boolean().default(false),
  draft: z.boolean().default(false),
  comments: z.enum(['none', 'asDisplayed', 'atEnd']).default('none'),
  errors: z.enum(['displayed', 'blank', 'dash', 'na']).default('displayed'),
  horizontalCentered: z.boolean().default(false),
  verticalCentered: z.boolean().default(false),
  /**
   * Page Layout > Background picture: tiled behind the grid, screen
   * only (never printed, Excel `<picture>` worksheet part). Image
   * bytes ride the workbook as base64, capped at 8 MiB decoded.
   */
  backgroundPicture: z
    .object({
      name: z.string().min(1).max(255),
      mediaType: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/bmp']),
      dataBase64: z.string().min(1).max(12_000_000),
    })
    .optional(),
  /** View toggles (Page Layout > Sheet Options / View > Show). */
  showGridLines: z.boolean().default(true),
  showHeadings: z.boolean().default(true),
});
export type SheetPageSetup = z.infer<typeof sheetPageSetupSchema>;
export const blankPageSetup = (): SheetPageSetup => sheetPageSetupSchema.parse({});

/** Chart types (slice 18, .agents/notes/requirements/sheet-charts.md). */
export const sheetChartTypeSchema = z.enum([
  'column',
  'columnStacked',
  'columnPercentStacked',
  'bar',
  'barStacked',
  'barPercentStacked',
  'line',
  'lineMarkers',
  'lineStacked',
  'linePercentStacked',
  'area',
  'areaStacked',
  'areaPercentStacked',
  'pie',
  'doughnut',
  'scatter',
  'scatterLines',
  'scatterSmooth',
  'histogram',
  'pareto',
]);
export type SheetChartType = z.infer<typeof sheetChartTypeSchema>;

export const sheetChartSeriesSchema = z.object({
  /** Literal series name; nameRef (A1 cell) wins when set. */
  name: z.string().max(255).optional(),
  nameRef: z.string().max(64).optional(),
  /** A1 range of values on the chart's sheet. */
  valuesRef: z.string().min(1).max(64),
  /** A1 range of category labels (defaults to the chart's). */
  categoriesRef: z.string().max(64).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  hidden: z.boolean().default(false),
});
export type SheetChartSeries = z.infer<typeof sheetChartSeriesSchema>;

/** Embedded chart object (slice 18). Computation is server-side. */
export const sheetChartSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(255),
  type: sheetChartTypeSchema.default('column'),
  title: z.string().max(512).optional(),
  /** Accessibility alt text (slice 22 review). */
  altText: z.string().max(1024).optional(),
  /** A1 cell the title is linked to (Excel linked chart title). */
  titleRef: z.string().max(64).optional(),
  categoryAxisTitle: z.string().max(512).optional(),
  valueAxisTitle: z.string().max(512).optional(),
  /** Source range the chart was created from (switch row/column). */
  dataRange: sheetRangeSchema.optional(),
  seriesIn: z.enum(['columns', 'rows']).default('columns'),
  categoriesRef: z.string().max(64).optional(),
  series: z.array(sheetChartSeriesSchema).min(1).max(255),
  legend: z.enum(['none', 'right', 'bottom', 'top', 'left']).default('bottom'),
  dataLabels: z
    .object({
      showValue: z.boolean().default(false),
      showCategory: z.boolean().default(false),
      showSeries: z.boolean().default(false),
      showPercent: z.boolean().default(false),
      showLeaderLines: z.boolean().default(false),
      position: z
        .enum(['outsideEnd', 'insideEnd', 'insideBase', 'center', 'bestFit'])
        .default('outsideEnd'),
    })
    .default({
      showValue: false,
      showCategory: false,
      showSeries: false,
      showPercent: false,
      showLeaderLines: false,
      position: 'outsideEnd',
    }),
  /** Excel gap width: 0-500 (% of bar width). */
  gapWidth: z.number().int().min(0).max(500).default(150),
  /** Excel series overlap: -100..100. */
  overlap: z.number().int().min(-100).max(100).default(-27),
  doughnutHoleSize: z.number().int().min(0).max(90).default(50),
  firstSliceAngle: z.number().int().min(0).max(360).default(0),
  palette: z.enum(['colorful', 'monochromatic']).default('colorful'),
  majorGridlines: z.boolean().default(true),
  showHiddenData: z.boolean().default(false),
  emptyCells: z.enum(['gap', 'zero', 'span']).default('gap'),
  valueAxis: z
    .object({
      min: z.number().optional(),
      max: z.number().optional(),
      majorUnit: z.number().positive().optional(),
      logScale: z.boolean().default(false),
      reverse: z.boolean().default(false),
    })
    .default({ logScale: false, reverse: false }),
  trendline: z
    .object({
      type: z
        .enum([
          'none',
          'linear',
          'exponential',
          'logarithmic',
          'power',
          'polynomial',
          'movingAverage',
        ])
        .default('none'),
      order: z.number().int().min(2).max(6).default(2),
      period: z.number().int().min(2).max(100).default(2),
      forecastForward: z.number().min(0).max(1000).default(0),
      forecastBackward: z.number().min(0).max(1000).default(0),
      displayEquation: z.boolean().default(false),
      displayRSquared: z.boolean().default(false),
    })
    .default({
      type: 'none',
      order: 2,
      period: 2,
      forecastForward: 0,
      forecastBackward: 0,
      displayEquation: false,
      displayRSquared: false,
    }),
  errorBars: z
    .object({
      kind: z
        .enum(['none', 'fixed', 'percentage', 'standardDeviation', 'standardError'])
        .default('none'),
      value: z.number().min(0).max(1_000_000).default(0),
    })
    .default({ kind: 'none', value: 0 }),
  /** Anchor cell + size in px; fully adjustable. */
  anchor: z
    .object({
      row: z.number().int().min(0).default(0),
      column: z.number().int().min(0).default(0),
      width: z.number().int().min(80).max(4000).default(480),
      height: z.number().int().min(60).max(4000).default(288),
    })
    .default({ row: 0, column: 0, width: 480, height: 288 }),
});
export type SheetChart = z.infer<typeof sheetChartSchema>;

export const sheetWorksheetSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(255),
  tabColor: z.string().max(64).optional(),
  hidden: z.number().int().optional(),
  rowCount: z.number().int().min(1).max(1_048_576).default(1000),
  columnCount: z.number().int().min(1).max(16_384).default(26),
  cellData: z.record(z.string(), z.record(z.string(), sheetCellSchema)).default({}),
  mergeData: z
    .array(
      z.object({
        startRow: z.number().int().min(0),
        startColumn: z.number().int().min(0),
        endRow: z.number().int().min(0),
        endColumn: z.number().int().min(0),
      }),
    )
    .default([]),
  rowData: z
    .record(z.string(), z.object({ h: z.number().optional(), hd: z.number().optional() }))
    .default({}),
  columnData: z
    .record(z.string(), z.object({ w: z.number().optional(), hd: z.number().optional() }))
    .default({}),
  conditionalFormats: z.array(sheetConditionalFormatSchema).max(512).default([]),
  /** Bound Table objects on this sheet (slice 13). */
  tables: z.array(sheetTableSchema).max(1024).default([]),
  /** Outline groups, collapse state, page breaks (slice 14). */
  outline: sheetOutlineSchema.default(blankOutline),
  /** Inserted hyperlinks on this sheet (slice 15). */
  hyperlinks: z.array(sheetHyperlinkSchema).max(65_530).default([]),
  /** Page setup + scale to fit (slice 16). */
  pageSetup: sheetPageSetupSchema.default(blankPageSetup),
  /** Formulas > Show Formulas toggle (slice 18). */
  showFormulas: z.boolean().default(false),
  /** Embedded chart objects (slice 18; forecast charts slice 21). */
  charts: z.array(sheetChartSchema).max(1024).default([]),
  dataValidations: z.array(sheetDataValidationSchema).max(512).default([]),
  freeze: z
    .object({
      xSplit: z.number().int().min(0),
      ySplit: z.number().int().min(0),
      startRow: z.number().int().min(0),
      startColumn: z.number().int().min(0),
    })
    .optional(),
  /** AutoFilter state: range plus per-column criteria (slice 8). */
  autoFilter: z
    .object({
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
    })
    .optional(),
});
export type SheetWorksheet = z.infer<typeof sheetWorksheetSchema>;

/**
 * Serialisable subset of slice 11's SheetFormatPatch stored on a named
 * cell style (.agents/notes/requirements/sheet-cell-styles.md): absolute values only,
 * no deltas and no clearFormats.
 */
export const sheetCellStyleFormatSchema = z.object({
  fontFamily: z.string().max(128).nullable().optional(),
  fontSize: z.number().min(1).max(409).nullable().optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z
    .enum(['none', 'single', 'double', 'singleAccounting', 'doubleAccounting'])
    .optional(),
  strikethrough: z.boolean().optional(),
  baseline: z.enum(['normal', 'superscript', 'subscript']).optional(),
  fontColor: z.string().max(16).nullable().optional(),
  fillColor: z.string().max(16).nullable().optional(),
  border: z
    .object({
      preset: z
        .enum([
          'none',
          'bottom',
          'top',
          'left',
          'right',
          'all',
          'outside',
          'thickBox',
          'doubleBottom',
          'inside',
          'insideHorizontal',
          'insideVertical',
        ])
        .optional(),
      style: z
        .enum([
          'thin',
          'hair',
          'dotted',
          'dashed',
          'dashDot',
          'dashDotDot',
          'double',
          'medium',
          'mediumDashed',
          'mediumDashDot',
          'mediumDashDotDot',
          'slantDashDot',
          'thick',
        ])
        .optional(),
      color: z.string().max(16).optional(),
      edges: z
        .object({
          top: z.boolean().optional(),
          right: z.boolean().optional(),
          bottom: z.boolean().optional(),
          left: z.boolean().optional(),
          diagonalDown: z.boolean().optional(),
          diagonalUp: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
  horizontal: z
    .enum(['left', 'center', 'right', 'justify', 'distributed', 'fill', 'centerContinuous'])
    .nullable()
    .optional(),
  vertical: z.enum(['top', 'middle', 'bottom', 'justify', 'distributed']).nullable().optional(),
  wrap: z.boolean().optional(),
  shrinkToFit: z.boolean().optional(),
  indent: z.number().int().min(0).max(250).optional(),
  orientation: z
    .union([z.number().min(-90).max(90), z.literal('vertical')])
    .nullable()
    .optional(),
  textDirection: z.enum(['ltr', 'rtl']).nullable().optional(),
  numberFormat: z.string().max(512).nullable().optional(),
});
export type SheetCellStyleFormat = z.infer<typeof sheetCellStyleFormatSchema>;

export const sheetWorkbookPropertiesSchema = z.object({
  title: z.string().max(512).optional(),
  author: z.string().max(512).optional(),
  lastModifiedBy: z.string().max(512).optional(),
  tags: z.string().max(1024).optional(),
  category: z.string().max(512).optional(),
  comments: z.string().max(4096).optional(),
  subject: z.string().max(512).optional(),
  company: z.string().max(512).optional(),
  manager: z.string().max(512).optional(),
  status: z.string().max(256).optional(),
  language: z.string().max(64).optional(),
});
export type SheetWorkbookProperties = z.infer<typeof sheetWorkbookPropertiesSchema>;

export const sheetCustomPropertySchema = z.object({
  name: z.string().trim().min(1).max(255),
  type: z.enum(['text', 'number', 'date', 'boolean']),
  value: z.union([z.string().max(4096), z.number(), z.boolean()]),
});
export type SheetCustomProperty = z.infer<typeof sheetCustomPropertySchema>;

/**
 * Serialisable Home Font/Alignment/Number format patch (slice 11/15);
 * the engine type is SheetFormatPatch in sheet-format.ts. Shared by
 * the format procedures and cell-style definitions (slice 15).
 * sheetCellStyleFormatSchema above is the absolute-values subset
 * (no deltas, no clearFormats) accepted by the named-style
 * procedures; stored definitions use this full patch shape.
 */
export const sheetFormatPatchSchema = z.object({
  fontFamily: z.string().max(128).nullable().optional(),
  fontSize: z.number().min(1).max(409).nullable().optional(),
  fontSizeDelta: z.number().int().min(-100).max(100).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z
    .enum(['none', 'single', 'double', 'singleAccounting', 'doubleAccounting'])
    .optional(),
  strikethrough: z.boolean().optional(),
  baseline: z.enum(['normal', 'superscript', 'subscript']).optional(),
  fontColor: z.string().max(16).nullable().optional(),
  fillColor: z.string().max(16).nullable().optional(),
  border: z
    .object({
      preset: z
        .enum([
          'none',
          'bottom',
          'top',
          'left',
          'right',
          'all',
          'outside',
          'thickBox',
          'doubleBottom',
          'inside',
          'insideHorizontal',
          'insideVertical',
        ])
        .optional(),
      style: z
        .enum([
          'thin',
          'hair',
          'dotted',
          'dashed',
          'dashDot',
          'dashDotDot',
          'double',
          'medium',
          'mediumDashed',
          'mediumDashDot',
          'mediumDashDotDot',
          'slantDashDot',
          'thick',
        ])
        .optional(),
      color: z.string().max(16).optional(),
      edges: z
        .object({
          top: z.boolean().optional(),
          right: z.boolean().optional(),
          bottom: z.boolean().optional(),
          left: z.boolean().optional(),
          diagonalDown: z.boolean().optional(),
          diagonalUp: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
  horizontal: z
    .enum(['left', 'center', 'right', 'justify', 'distributed', 'fill', 'centerContinuous'])
    .nullable()
    .optional(),
  vertical: z.enum(['top', 'middle', 'bottom', 'justify', 'distributed']).nullable().optional(),
  wrap: z.boolean().optional(),
  shrinkToFit: z.boolean().optional(),
  indent: z.number().int().min(0).max(250).optional(),
  indentDelta: z.number().int().min(-250).max(250).optional(),
  orientation: z
    .union([z.number().min(-90).max(90), z.literal('vertical')])
    .nullable()
    .optional(),
  textDirection: z.enum(['ltr', 'rtl']).nullable().optional(),
  numberFormat: z.string().max(512).nullable().optional(),
  decimalsDelta: z.number().int().min(-30).max(30).optional(),
  clearFormats: z.boolean().optional(),
});

/**
 * Named cell style definition (slices 12 + 15,
 * .agents/notes/requirements/sheet-cell-styles.md): custom styles and built-in
 * overrides. Two engines share this definition: slice 12
 * (sheet-styles) writes `patch` (a SheetFormatPatch, kept as a
 * record here to avoid a model/format import cycle; procedures
 * validate its shape at the boundary) and the named-style engine
 * (sheet-cell-styles) writes `format`; writers mirror both fields
 * and readers fall back to the other, so either engine sees the
 * other's styles. `format` defaults to {} so parsed workbooks
 * always carry a definition; `patch` is optional (catalogue
 * literals carry only `format`) and writers mirror it with
 * `format`, readers fall back to whichever field is present.
 */
export const sheetCellStyleSchema = z.object({
  name: z.string().trim().min(1).max(255),
  builtIn: z.boolean().optional(),
  category: z.string().max(128).optional(),
  format: sheetFormatPatchSchema.default({}),
  /** Slice-12 shape: SheetFormatPatch kept as a record; mirrored with `format`. */
  patch: z.record(z.string(), z.unknown()).optional(),
  /** Stored on the definition; enforcement is the Protection section. */
  protection: z
    .object({ locked: z.boolean().optional(), hidden: z.boolean().optional() })
    .optional(),
});
export type SheetCellStyle = z.infer<typeof sheetCellStyleSchema>;

/** Custom table style definition (slice 12). */
export const sheetTableStyleSchema = z.object({
  name: z.string().trim().min(1).max(255),
  headerFill: z.string().max(16),
  headerColor: z.string().max(16).default('#ffffff'),
  bandFill: z.string().max(16),
  totalFill: z.string().max(16).optional(),
});
export type SheetTableStyle = z.infer<typeof sheetTableStyleSchema>;

/** Workbook theme (slice 17, .agents/notes/requirements/sheet-themes.md). */
export const sheetThemeColorSlotSchema = z.enum([
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
]);
export type SheetThemeColorSlot = z.infer<typeof sheetThemeColorSlotSchema>;
export const themeHex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
