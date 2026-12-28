import { z } from 'zod';

/**
 * Sheet workbook model: the Univer snapshot subset Dockflow persists and
 * exchanges with the server (docs/plans/sheet-app.md). The server owns
 * calculation and xlsx conversion; the client renders this with Univer.
 */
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
/** Bound Excel Table object (slice 13, docs/plans/sheet-tables.md). */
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

/** Outline/grouping state (slice 14, docs/plans/sheet-outline.md). */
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

/** Inserted hyperlink (slice 15, docs/plans/sheet-links-symbols.md). */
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

/** Page setup + scale to fit (slice 16, docs/plans/sheet-page-setup.md). */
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
  /** View toggles (Page Layout > Sheet Options / View > Show). */
  showGridLines: z.boolean().default(true),
  showHeadings: z.boolean().default(true),
});
export type SheetPageSetup = z.infer<typeof sheetPageSetupSchema>;
export const blankPageSetup = (): SheetPageSetup => sheetPageSetupSchema.parse({});

/** Chart types (slice 18, docs/plans/sheet-charts.md). */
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
 * cell style (docs/plans/sheet-cell-styles.md): absolute values only,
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
export type SheetFormatPatchInput = z.infer<typeof sheetFormatPatchSchema>;

/**
 * Named cell style definition (slices 12 + 15,
 * docs/plans/sheet-cell-styles.md): custom styles and built-in
 * overrides. Two engines share this definition: slice 12
 * (sheet-styles) writes `patch` (a SheetFormatPatch, kept as a
 * record here to avoid a model/format import cycle; procedures
 * validate its shape at the boundary) and the named-style engine
 * (sheet-cell-styles) writes `format`; writers mirror both fields
 * and readers fall back to the other, so either engine sees the
 * other's styles. `format` defaults to {} so parsed workbooks
 * always carry a definition; `patch` defaults to {} and writers
 * mirror it with `format`, so catalogue literals carrying only
 * `format` still parse with both fields present.
 */
export const sheetCellStyleSchema = z.object({
  name: z.string().trim().min(1).max(255),
  builtIn: z.boolean().optional(),
  category: z.string().max(128).optional(),
  format: sheetFormatPatchSchema.default({}),
  /** Slice-12 shape: SheetFormatPatch kept as a record; mirrored with `format`. */
  patch: z.record(z.string(), z.unknown()).default({}),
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

/** Workbook theme (slice 17, docs/plans/sheet-themes.md). */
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
const themeHex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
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
const zoomPercent = z.number().int().min(10).max(400);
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
