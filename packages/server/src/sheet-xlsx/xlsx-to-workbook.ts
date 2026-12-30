import {
  blankPageSetup,
  columnLetters,
  defaultCalculation,
  defaultReviewSettings,
  defaultViewSettings,
  officeTheme,
  type SheetHyperlink,
  type SheetPageSetup,
  type SheetWorkbook,
  type SheetWorksheet,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { paperSizeFromCode } from '@dockflow/plugin-sheet/functions/sheet-page-setup';
import { themeFromXml } from '@dockflow/plugin-sheet/functions/sheet-theme-xml';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { readCellStylesFromXlsx } from './cell-styles-xml';
import { excelCellToSheetCell } from './excel-cell-to-sheet-cell';
import { parseCellRange } from './parse-cell-range';
import { parseCellStylesFromXlsx } from './parse-cell-styles-from-xlsx';

/**
 * ExcelJS drops rowBreaks in its worksheet model setter on import,
 * so manual page breaks are read from the sheet XML directly
 * (workbook.xml sheet order -> rels target -> <rowBreaks><brk id>).
 * Break id N = break before 0-based row N.
 */
interface SheetXmlExtras {
  rowBreaks: number[][];
  colBreaks: number[][];
  /** localSheetId -> print-area ranges (ExcelJS keeps only the first). */
  printAreas: Map<number, string>;
  /** ref -> tooltip/display/location attrs ExcelJS drops on import. */
  hyperlinkAttrs: Map<string, { tooltip?: string; display?: string; location?: string }>[];
  /** Workbook theme from xl/theme/theme1.xml (slice 17). */
  theme?: SheetWorkbook['theme'] | undefined;
  /** calcPr + workbookPr date1904 (slice 19). */
  calculation?: SheetWorkbook['calculation'] | undefined;
  /** Per-sheet background picture from <picture r:id> + media part. */
  backgroundPictures: (SheetPageSetup['backgroundPicture'] | undefined)[];
}

/**
 * Worksheet background picture (Page Layout > Background): the
 * <picture r:id> element resolves through the sheet relationships
 * to an xl/media image part. Unsupported types and pictures over
 * the model's 8 MiB cap are skipped, not fatal.
 */
async function backgroundPictureFromSheet(
  zip: JSZip,
  sheetPath: string,
  sheetXml: string,
): Promise<SheetPageSetup['backgroundPicture'] | undefined> {
  const relId = /<picture\b[^>]*\br:id="([^"]+)"/.exec(sheetXml)?.[1];
  if (!relId) return undefined;
  const slash = sheetPath.lastIndexOf('/');
  const relsPath = `${sheetPath.slice(0, slash)}/_rels/${sheetPath.slice(slash + 1)}.rels`;
  const relsXml = await zip.file(relsPath)?.async('string');
  if (!relsXml) return undefined;
  let target: string | undefined;
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const tag = match[0];
    if (tag.includes(`Id="${relId}"`)) target = /\bTarget="([^"]+)"/.exec(tag)?.[1];
  }
  if (!target) return undefined;
  const parts = target.startsWith('/')
    ? target.slice(1).split('/')
    : [...sheetPath.slice(0, slash).split('/'), ...target.split('/')];
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === '..') resolved.pop();
    else if (part && part !== '.') resolved.push(part);
  }
  const mediaPath = resolved.join('/');
  const mediaTypes = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    bmp: 'image/bmp',
  } as const;
  const ext = mediaPath.split('.').pop()?.toLowerCase() ?? '';
  const mediaType = mediaTypes[ext as keyof typeof mediaTypes];
  if (!mediaType) return undefined;
  const bytes = await zip.file(mediaPath)?.async('nodebuffer');
  if (!bytes || bytes.length === 0 || bytes.length > 8 * 1024 * 1024) return undefined;
  return {
    name: mediaPath.split('/').pop() ?? `background.${ext}`,
    mediaType,
    dataBase64: bytes.toString('base64'),
  };
}

async function readSheetXmlExtras(bytes: Buffer): Promise<SheetXmlExtras> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
    const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
    if (!workbookXml || !relsXml)
      return {
        rowBreaks: [],
        colBreaks: [],
        printAreas: new Map(),
        hyperlinkAttrs: [],
        backgroundPictures: [],
      };
    const targets = new Map<string, string>();
    for (const match of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
      targets.set(match[1] as string, match[2] as string);
    }
    const breaks: number[][] = [];
    const colBreaks: number[][] = [];
    const hyperlinkAttrs: SheetXmlExtras['hyperlinkAttrs'] = [];
    const backgroundPictures: SheetXmlExtras['backgroundPictures'] = [];
    for (const match of workbookXml.matchAll(/<sheet[^>]*r:id="([^"]+)"/g)) {
      const target = targets.get(match[1] as string) ?? '';
      const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
      const xml = await zip.file(path)?.async('string');
      const section = xml?.match(/<rowBreaks[^>]*>(.*?)<\/rowBreaks>/)?.[1] ?? '';
      breaks.push([...section.matchAll(/<brk[^>]*\bid="(\d+)"/g)].map((brk) => Number(brk[1])));
      const colSection = xml?.match(/<colBreaks[^>]*>(.*?)<\/colBreaks>/)?.[1] ?? '';
      colBreaks.push(
        [...colSection.matchAll(/<brk[^>]*\bid="(\d+)"/g)].map((brk) => Number(brk[1])),
      );
      const attrs = new Map<string, { tooltip?: string; display?: string; location?: string }>();
      for (const match of (xml ?? '').matchAll(/<hyperlink\b([^>]*)\/>/g)) {
        const raw = match[1] as string;
        const attr = (name: string) =>
          raw
            .match(new RegExp(`\\b${name}="([^"]*)"`))?.[1]
            ?.replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&');
        const ref = attr('ref');
        if (!ref) continue;
        const entry: { tooltip?: string; display?: string; location?: string } = {};
        const tooltip = attr('tooltip');
        if (tooltip) entry.tooltip = tooltip;
        const display = attr('display');
        if (display) entry.display = display;
        const location = attr('location');
        if (location) entry.location = location;
        if (Object.keys(entry).length) attrs.set(ref, entry);
      }
      hyperlinkAttrs.push(attrs);
      backgroundPictures.push(await backgroundPictureFromSheet(zip, path, xml ?? ''));
    }
    const themeXml = await zip.file('xl/theme/theme1.xml')?.async('string');
    const printAreas = new Map<number, string>();
    for (const match of workbookXml.matchAll(
      /<definedName[^>]*name="_xlnm\.Print_Area"[^>]*localSheetId="(\d+)"[^>]*>([^<]*)<\/definedName>/g,
    ))
      printAreas.set(Number(match[1]), match[2] as string);
    const calcPr = workbookXml.match(/<calcPr\b([^>]*)\/>/)?.[1] ?? '';
    const calcAttr = (attrName: string) => new RegExp(`\\b${attrName}="([^"]*)"`).exec(calcPr)?.[1];
    const calcMode = calcAttr('calcMode');
    const calculation: SheetWorkbook['calculation'] = {
      ...defaultCalculation(),
      mode:
        calcMode === 'manual'
          ? 'manual'
          : calcMode === 'autoNoTable'
            ? 'autoExceptDataTables'
            : 'auto',
      iterate: calcAttr('iterate') === '1' || calcAttr('iterate') === 'true',
      maxIterations: Math.min(32767, Math.max(1, Number(calcAttr('iterateCount')) || 100)),
      maxChange: Number(calcAttr('iterateDelta')) > 0 ? Number(calcAttr('iterateDelta')) : 0.001,
      fullCalcOnLoad: calcAttr('fullCalcOnLoad') === '1' || calcAttr('fullCalcOnLoad') === 'true',
      date1904: /<workbookPr\b[^>]*\bdate1904="(1|true)"/.test(workbookXml),
    };
    return {
      rowBreaks: breaks,
      colBreaks,
      printAreas,
      hyperlinkAttrs,
      theme: themeXml ? themeFromXml(themeXml) : undefined,
      calculation,
      backgroundPictures,
    };
  } catch {
    return {
      rowBreaks: [],
      colBreaks: [],
      printAreas: new Map(),
      hyperlinkAttrs: [],
      backgroundPictures: [],
    };
  }
}

/** ExcelJS hyperlink cell value -> model hyperlink (slice 15). */
function hyperlinkFromExcelCell(raw: unknown, row: number, column: number): SheetHyperlink | null {
  const value = raw as { hyperlink?: string; text?: string; tooltip?: string } | null;
  if (!value || typeof value !== 'object' || typeof value.hyperlink !== 'string') return null;
  const target = value.hyperlink;
  const range = { startRow: row, startColumn: column, endRow: row, endColumn: column };
  const display = value.text ? { display: String(value.text) } : {};
  const tooltip = value.tooltip ? { tooltip: String(value.tooltip) } : {};
  if (target.startsWith('#'))
    return { range, kind: 'place', target: target.slice(1), ...display, ...tooltip };
  if (/^mailto:/i.test(target)) return { range, kind: 'email', target, ...display, ...tooltip };
  if (/^(https?|ftp):\/\//i.test(target))
    return { range, kind: 'web', target, ...display, ...tooltip };
  const hash = target.indexOf('#');
  return hash > 0 && target.slice(hash + 1).includes('!')
    ? {
        range,
        kind: 'file',
        target: target.slice(0, hash),
        location: target.slice(hash + 1),
        ...display,
        ...tooltip,
      }
    : { range, kind: 'file', target, ...display, ...tooltip };
}

/** ExcelJS pageSetup/headerFooter -> model page setup (slice 16). */
function pageSetupFromExcel(
  ws: ExcelJS.Worksheet,
  columnBreaks: number[],
  printAreaXml?: string,
  backgroundPicture?: SheetPageSetup['backgroundPicture'],
): SheetPageSetup {
  const setup = blankPageSetup();
  const raw = (ws.pageSetup ?? {}) as unknown as Record<string, unknown>;
  const num = (key: string) =>
    typeof raw[key] === 'number' && Number.isFinite(raw[key]) ? (raw[key] as number) : undefined;
  if (raw.orientation === 'landscape' || raw.orientation === 'portrait')
    setup.orientation = raw.orientation;
  setup.paperSize = paperSizeFromCode(num('paperSize'));
  const margins = raw.margins as Record<string, unknown> | undefined;
  if (margins) {
    for (const key of ['left', 'right', 'top', 'bottom', 'header', 'footer'] as const) {
      const value = margins[key];
      if (typeof value === 'number' && value >= 0 && value <= 10) setup.margins[key] = value;
    }
  }
  setup.fitToPage = raw.fitToPage === true;
  setup.fitToWidth = Math.max(0, Math.trunc(num('fitToWidth') ?? setup.fitToWidth));
  setup.fitToHeight = Math.max(0, Math.trunc(num('fitToHeight') ?? setup.fitToHeight));
  const scale = num('scale');
  if (scale !== undefined) setup.scale = Math.min(400, Math.max(10, Math.trunc(scale)));
  if (raw.pageOrder === 'overThenDown' || raw.pageOrder === 'downThenOver')
    setup.pageOrder = raw.pageOrder;
  const firstPage = num('firstPageNumber');
  if (firstPage !== undefined) setup.firstPageNumber = Math.trunc(firstPage);
  setup.blackAndWhite = raw.blackAndWhite === true;
  setup.draft = raw.draft === true;
  setup.printGridlines = raw.showGridLines === true;
  setup.printHeadings = raw.showRowColHeaders === true;
  setup.horizontalCentered = raw.horizontalCentered === true;
  setup.verticalCentered = raw.verticalCentered === true;
  setup.comments =
    raw.cellComments === 'asDisplayed' || raw.cellComments === 'atEnd' ? raw.cellComments : 'none';
  setup.errors =
    raw.errors === 'blank' || raw.errors === 'dash'
      ? raw.errors
      : raw.errors === 'NA'
        ? 'na'
        : 'displayed';
  const printAreaText = printAreaXml ?? (typeof raw.printArea === 'string' ? raw.printArea : '');
  if (printAreaText)
    setup.printArea = printAreaText
      .split(',')
      .map((ref) => parseCellRange(ref.replace(/^.*!/, '')));
  setup.printTitles = printTitlesFromExcel(raw);
  setup.columnBreaks = [...new Set(columnBreaks.filter((c) => c > 0))].sort((a, b) => a - b);
  setup.headerFooter = headerFooterFromExcel(ws, setup.headerFooter);
  if (backgroundPicture) setup.backgroundPicture = backgroundPicture;
  const view = ws.views?.[0] as unknown as Record<string, unknown> | undefined;
  if (view) {
    if (typeof view.showGridLines === 'boolean') setup.showGridLines = view.showGridLines;
    if (typeof view.showRowColHeaders === 'boolean') setup.showHeadings = view.showRowColHeaders;
  }
  return setup;
}

function printTitlesFromExcel(raw: Record<string, unknown>): SheetPageSetup['printTitles'] {
  const titles: SheetPageSetup['printTitles'] = {};
  const rowMatch = /\$?(\d+):\$?(\d+)/.exec(
    typeof raw.printTitlesRow === 'string' ? raw.printTitlesRow : '',
  );
  if (rowMatch) titles.rows = { start: Number(rowMatch[1]) - 1, end: Number(rowMatch[2]) - 1 };
  const colMatch = /\$?([A-Z]+):\$?([A-Z]+)/i.exec(
    typeof raw.printTitlesColumn === 'string' ? raw.printTitlesColumn : '',
  );
  if (colMatch) {
    const toIndex = (letters: string) => {
      let n = 0;
      for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
      return n - 1;
    };
    titles.columns = {
      start: toIndex(colMatch[1] as string),
      end: toIndex(colMatch[2] as string),
    };
  }
  return titles;
}

function headerFooterFromExcel(
  ws: ExcelJS.Worksheet,
  fallback: SheetPageSetup['headerFooter'],
): SheetPageSetup['headerFooter'] {
  const hf = (ws.headerFooter ?? {}) as unknown as Record<string, unknown>;
  const text = (key: string) => (typeof hf[key] === 'string' ? (hf[key] as string) : '');
  return {
    ...fallback,
    oddHeader: text('oddHeader'),
    oddFooter: text('oddFooter'),
    evenHeader: text('evenHeader'),
    evenFooter: text('evenFooter'),
    firstHeader: text('firstHeader'),
    firstFooter: text('firstFooter'),
    differentFirst: hf.differentFirst === true,
    differentOddEven: hf.differentOddEven === true,
  };
}

export async function xlsxToWorkbook(bytes: Buffer, name: string): Promise<SheetWorkbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as ExcelJS.Buffer);
  const xmlExtras = await readSheetXmlExtras(bytes);
  const rowBreaksBySheet = xmlExtras.rowBreaks;
  const sheets: Record<string, SheetWorksheet> = {};
  const sheetOrder: string[] = [];
  wb.eachSheet((ws, index) => {
    const id = `sheet-${index}`;
    sheetOrder.push(id);
    const cellData: SheetWorksheet['cellData'] = {};
    const hyperlinks: SheetHyperlink[] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const link = hyperlinkFromExcelCell(cell.value, rowNumber - 1, colNumber - 1);
        if (link) hyperlinks.push(link);
        const converted = excelCellToSheetCell(cell);
        if (!converted) return;
        const r = String(rowNumber - 1);
        cellData[r] ??= {};
        cellData[r][String(colNumber - 1)] = converted;
      });
    });
    for (const link of hyperlinks) {
      const ref = `${columnLetters(link.range.startColumn)}${link.range.startRow + 1}`;
      const attrs = xmlExtras.hyperlinkAttrs[index - 1]?.get(ref);
      if (attrs?.tooltip && !link.tooltip) link.tooltip = attrs.tooltip;
      if (attrs?.display && !link.display) link.display = attrs.display;
      if (attrs?.location && !link.location && link.kind === 'file') link.location = attrs.location;
    }
    const mergeData = (ws.model.merges ?? []).map((range) => parseCellRange(range));
    const columnData: SheetWorksheet['columnData'] = {};
    ws.columns?.forEach((col, i) => {
      if (col?.width) columnData[String(i)] = { w: Math.round(col.width * 7) };
      if (col?.hidden) columnData[String(i)] = { ...columnData[String(i)], hd: 1 };
    });
    const rowData: SheetWorksheet['rowData'] = {};
    const rowLevels: Record<string, number> = {};
    ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      if (row.height) rowData[String(rowNumber - 1)] = { h: Math.round(row.height * 1.333) };
      if (row.hidden) rowData[String(rowNumber - 1)] = { ...rowData[String(rowNumber - 1)], hd: 1 };
      if (row.outlineLevel) rowLevels[String(rowNumber - 1)] = Math.min(7, row.outlineLevel);
    });
    const columnLevels: Record<string, number> = {};
    ws.columns?.forEach((col, i) => {
      if (col?.outlineLevel) columnLevels[String(i)] = Math.min(7, col.outlineLevel);
    });
    const outlineProperties = ws.properties?.outlineProperties;
    const view = ws.views?.[0];
    sheets[id] = {
      id,
      name: ws.name,
      hidden: ws.state === 'hidden' ? 1 : ws.state === 'veryHidden' ? 2 : 0,
      tabColor: ws.properties?.tabColor?.argb
        ? `#${String(ws.properties.tabColor.argb).slice(-6)}`
        : undefined,
      rowCount: Math.max(1000, ws.rowCount),
      columnCount: Math.max(26, ws.columnCount),
      cellData,
      mergeData,
      tables: (ws.getTables?.() ?? []).map((entry) => {
        const model = (entry as { table?: Record<string, unknown> }).table ?? {};
        const ref = String(model.tableRef ?? model.ref ?? 'A1');
        const style = (model.style ?? {}) as Record<string, unknown>;
        const theme = /^TableStyle(Light|Medium|Dark)(\d+)$/.exec(String(style.theme ?? ''));
        const columns = ((model.columns ?? []) as Record<string, unknown>[]).map((column) => ({
          name: String(column.name ?? 'Column'),
          totalFunction:
            column.totalsRowFunction && column.totalsRowFunction !== 'none'
              ? (column.totalsRowFunction as never)
              : undefined,
          totalLabel: column.totalsRowLabel as string | undefined,
          totalFormula:
            column.totalsRowFunction === 'custom'
              ? (column.totalsRowFormula as string | undefined)
              : undefined,
        }));
        return {
          id: `table-${String(model.name ?? 'imported')}`,
          name: String(model.name ?? 'Table'),
          range: parseCellRange(ref),
          headerRow: model.headerRow !== false,
          totalRow: model.totalsRow === true,
          styleId: theme ? `${(theme[1] as string).toLowerCase()}-${theme[2]}` : 'medium-2',
          options: {
            bandedRows: style.showRowStripes === true,
            bandedColumns: style.showColumnStripes === true,
            firstColumn: style.showFirstColumn === true,
            lastColumn: style.showLastColumn === true,
            filterButtons: true,
          },
          columns: columns.length ? columns : [{ name: 'Column1' }],
        };
      }),
      rowData,
      columnData,
      hyperlinks,
      pageSetup: pageSetupFromExcel(
        ws,
        xmlExtras.colBreaks[index - 1] ?? [],
        xmlExtras.printAreas.get(index - 1),
        xmlExtras.backgroundPictures[index - 1],
      ),
      outline: {
        summaryBelow: outlineProperties?.summaryBelow !== false,
        summaryRight: outlineProperties?.summaryRight !== false,
        showSymbols: true,
        rowLevels,
        columnLevels,
        collapsedRows: [],
        collapsedColumns: [],
        rowBreaks: rowBreaksBySheet[index - 1] ?? [],
      },
      conditionalFormats: (
        (
          ws as unknown as {
            conditionalFormattings?: { ref: string; rules: Record<string, unknown>[] }[];
          }
        ).conditionalFormattings ?? []
      ).flatMap((cf) =>
        cf.rules.map((rule) => ({
          range: parseCellRange(cf.ref),
          type: (rule.type === 'containsText'
            ? 'containsText'
            : rule.type === 'top10'
              ? 'top10'
              : rule.type === 'aboveAverage'
                ? 'aboveAverage'
                : rule.type === 'expression'
                  ? 'expression'
                  : 'cellIs') as never,
          operator: rule.operator as never,
          formulae: ((rule.formulae as unknown[]) ?? []).map(String),
          text: rule.text as string | undefined,
          rank: rule.rank as number | undefined,
          percent: rule.percent as boolean | undefined,
          bottom: rule.bottom as boolean | undefined,
          aboveAverage: rule.aboveAverage as boolean | undefined,
          priority: Number(rule.priority ?? 1),
          style: {},
        })),
      ),
      showFormulas: false,
      charts: [],
      dataValidations: Object.entries(
        (ws as unknown as { dataValidations?: { model?: Record<string, Record<string, unknown>> } })
          .dataValidations?.model ?? {},
      ).map(([ref, rule]) => ({
        range: parseCellRange(ref),
        type: (rule.type === 'whole' ||
        rule.type === 'decimal' ||
        rule.type === 'list' ||
        rule.type === 'date' ||
        rule.type === 'time' ||
        rule.type === 'textLength' ||
        rule.type === 'custom'
          ? rule.type
          : 'any') as never,
        operator: rule.operator as never,
        formulae: ((rule.formulae as unknown[]) ?? []).map(String),
        allowBlank: rule.allowBlank !== false,
        showDropDown: rule.showDropDown as boolean | undefined,
        promptTitle: rule.promptTitle as string | undefined,
        prompt: rule.prompt as string | undefined,
        errorTitle: rule.errorTitle as string | undefined,
        error: rule.error as string | undefined,
        errorStyle: rule.errorStyle as never,
      })),
      freeze:
        view?.state === 'frozen'
          ? {
              xSplit: view.xSplit ?? 0,
              ySplit: view.ySplit ?? 0,
              startRow: view.ySplit ?? 0,
              startColumn: view.xSplit ?? 0,
            }
          : undefined,
    };
  });
  if (!sheetOrder.length) throw new Error('Workbook has no sheets');
  const definedNames: SheetWorkbook['definedNames'] = [];
  for (const entry of wb.definedNames.model ?? []) {
    // Print area/titles are consumed into pageSetup (slice 16).
    if (/print_(area|titles)/i.test(entry.name)) continue;
    for (const refersTo of entry.ranges ?? []) definedNames.push({ name: entry.name, refersTo });
  }
  // Both named-style readers run: parseCellStylesFromXlsx also
  // recovers deleted built-ins, readCellStylesFromXlsx resolves the
  // full xf chain. Union by style name (the xf-resolved definition
  // wins) and merge assignments per sheet.
  const parsedStyles = await parseCellStylesFromXlsx(bytes).catch(() => null);
  const clean = (v: string | undefined) => (v?.trim() ? v.slice(0, 512) : undefined);
  const namedStyles = await readCellStylesFromXlsx(bytes);
  const cellStylesByName = new Map<string, SheetWorkbook['cellStyles'][number]>();
  for (const style of parsedStyles?.cellStyles ?? []) {
    cellStylesByName.set(style.name.toLowerCase(), style);
  }
  for (const style of namedStyles.cellStyles) {
    const existing = cellStylesByName.get(style.name.toLowerCase());
    cellStylesByName.set(style.name.toLowerCase(), {
      ...existing,
      ...style,
      patch: style.patch ?? existing?.patch,
      protection: style.protection ?? existing?.protection,
    });
  }
  const cellStyleAssignments: SheetWorkbook['cellStyleAssignments'] = {};
  for (const source of [
    parsedStyles?.assignmentsBySheetIndex ?? {},
    namedStyles.assignmentsBySheetIndex,
  ]) {
    for (const [index, assignments] of Object.entries(source)) {
      const sheetId = sheetOrder[Number(index)];
      if (sheetId) {
        cellStyleAssignments[sheetId] = { ...cellStyleAssignments[sheetId], ...assignments };
      }
    }
  }
  return {
    definedNames,
    id: `workbook-${Date.now().toString(36)}`,
    name,
    appVersion: '1.7.0',
    locale: 'enUS',
    styles: {},
    sheetOrder,
    sheets,
    properties: {
      title: clean(wb.title),
      author: clean(wb.creator),
      lastModifiedBy: clean(wb.lastModifiedBy),
      tags: wb.keywords?.trim() ? wb.keywords.slice(0, 1024) : undefined,
      category: clean(wb.category),
      comments: wb.description?.trim() ? wb.description.slice(0, 4096) : undefined,
      subject: clean(wb.subject),
      company: clean(wb.company),
      manager: clean(wb.manager),
      status: clean((wb as { contentStatus?: string }).contentStatus),
      language: clean((wb as { language?: string }).language),
    },
    customProperties: [],
    customLists: [],
    cellStyles: [...cellStylesByName.values()],
    deletedBuiltInCellStyles: parsedStyles?.deletedBuiltInCellStyles ?? [],
    cellStyleAssignments,
    tableStyles: [],
    recentSymbols: [],
    theme: xmlExtras.theme ?? officeTheme(),
    customThemes: [],
    watches: [],
    calculation: xmlExtras.calculation ?? defaultCalculation(),
    scenarios: [],
    comments: [],
    notes: [],
    review: defaultReviewSettings(),
    view: {
      ...defaultViewSettings(),
      activeSheetId: sheetOrder[0],
      activeWindowId: 'window-1',
    },
    customViews: [],
    sheetViews: [],
    windows: [
      {
        id: 'window-1',
        title: `${name}:1`,
        sheetId: sheetOrder[0] as string,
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
    final: false,
  };
}
