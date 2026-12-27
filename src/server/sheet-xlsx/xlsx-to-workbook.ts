import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type { SheetWorkbook, SheetWorksheet } from '../../lib/sheet-model';
import { excelCellToSheetCell } from './excel-cell-to-sheet-cell';
import { parseCellRange } from './parse-cell-range';

/**
 * ExcelJS drops rowBreaks in its worksheet model setter on import,
 * so manual page breaks are read from the sheet XML directly
 * (workbook.xml sheet order -> rels target -> <rowBreaks><brk id>).
 * Break id N = break before 0-based row N.
 */
async function readRowBreaks(bytes: Buffer): Promise<number[][]> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
    const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
    if (!workbookXml || !relsXml) return [];
    const targets = new Map<string, string>();
    for (const match of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
      targets.set(match[1] as string, match[2] as string);
    }
    const breaks: number[][] = [];
    for (const match of workbookXml.matchAll(/<sheet[^>]*r:id="([^"]+)"/g)) {
      const target = targets.get(match[1] as string) ?? '';
      const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
      const xml = await zip.file(path)?.async('string');
      const section = xml?.match(/<rowBreaks[^>]*>(.*?)<\/rowBreaks>/)?.[1] ?? '';
      breaks.push([...section.matchAll(/<brk[^>]*\bid="(\d+)"/g)].map((brk) => Number(brk[1])));
    }
    return breaks;
  } catch {
    return [];
  }
}

export async function xlsxToWorkbook(bytes: Buffer, name: string): Promise<SheetWorkbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as ExcelJS.Buffer);
  const rowBreaksBySheet = await readRowBreaks(bytes);
  const sheets: Record<string, SheetWorksheet> = {};
  const sheetOrder: string[] = [];
  wb.eachSheet((ws, index) => {
    const id = `sheet-${index}`;
    sheetOrder.push(id);
    const cellData: SheetWorksheet['cellData'] = {};
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const converted = excelCellToSheetCell(cell);
        if (!converted) return;
        const r = String(rowNumber - 1);
        cellData[r] ??= {};
        cellData[r][String(colNumber - 1)] = converted;
      });
    });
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
    final: false,
  };
}
