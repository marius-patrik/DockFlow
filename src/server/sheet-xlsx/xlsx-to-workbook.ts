import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  columnLetters,
  type SheetHyperlink,
  type SheetWorkbook,
  type SheetWorksheet,
} from '../../lib/sheet-model';
import { excelCellToSheetCell } from './excel-cell-to-sheet-cell';
import { parseCellRange } from './parse-cell-range';

/**
 * ExcelJS drops rowBreaks in its worksheet model setter on import,
 * so manual page breaks are read from the sheet XML directly
 * (workbook.xml sheet order -> rels target -> <rowBreaks><brk id>).
 * Break id N = break before 0-based row N.
 */
interface SheetXmlExtras {
  rowBreaks: number[][];
  /** ref -> tooltip/display/location attrs ExcelJS drops on import. */
  hyperlinkAttrs: Map<string, { tooltip?: string; display?: string; location?: string }>[];
}

async function readSheetXmlExtras(bytes: Buffer): Promise<SheetXmlExtras> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
    const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
    if (!workbookXml || !relsXml) return { rowBreaks: [], hyperlinkAttrs: [] };
    const targets = new Map<string, string>();
    for (const match of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
      targets.set(match[1] as string, match[2] as string);
    }
    const breaks: number[][] = [];
    const hyperlinkAttrs: SheetXmlExtras['hyperlinkAttrs'] = [];
    for (const match of workbookXml.matchAll(/<sheet[^>]*r:id="([^"]+)"/g)) {
      const target = targets.get(match[1] as string) ?? '';
      const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
      const xml = await zip.file(path)?.async('string');
      const section = xml?.match(/<rowBreaks[^>]*>(.*?)<\/rowBreaks>/)?.[1] ?? '';
      breaks.push([...section.matchAll(/<brk[^>]*\bid="(\d+)"/g)].map((brk) => Number(brk[1])));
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
        if (attr('tooltip')) entry.tooltip = attr('tooltip');
        if (attr('display')) entry.display = attr('display');
        if (attr('location')) entry.location = attr('location');
        if (Object.keys(entry).length) attrs.set(ref, entry);
      }
      hyperlinkAttrs.push(attrs);
    }
    return { rowBreaks: breaks, hyperlinkAttrs };
  } catch {
    return { rowBreaks: [], hyperlinkAttrs: [] };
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
    for (const refersTo of entry.ranges ?? []) definedNames.push({ name: entry.name, refersTo });
  }
  const clean = (v: string | undefined) => (v?.trim() ? v.slice(0, 512) : undefined);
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
    cellStyles: [],
    tableStyles: [],
    recentSymbols: [],
    final: false,
  };
}
import type { SheetWorkbook, SheetWorksheet } from '../../lib/sheet-model';
