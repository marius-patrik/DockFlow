import ExcelJS from 'exceljs';
import {
  columnLetters,
  type SheetCell,
  type SheetWorkbook,
  type SheetWorksheet,
} from '../lib/sheet-model';
import { withComputedValues } from './sheet-calc';

/**
 * Server-side .xlsx <-> SheetWorkbook conversion via ExcelJS
 * (docs/plans/sheet-app.md). Values, formulas, merges, dimensions, freeze
 * panes and basic font/fill/alignment/number-format styles round-trip.
 */

function parseRange(ref: string) {
  const [start, end] = ref.split(':');
  const parse = (r: string) => {
    const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(r.trim());
    let col = 0;
    for (const ch of (m?.[1] ?? 'A').toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
    return { row: Number(m?.[2] ?? 1) - 1, col: col - 1 };
  };
  const a = parse(start);
  const b = parse(end ?? start);
  return { startRow: a.row, startColumn: a.col, endRow: b.row, endColumn: b.col };
}
function rangeRef(range: {
  startRow: number;
  startColumn: number;
  endRow: number;
  endColumn: number;
}) {
  return `${columnLetters(range.startColumn)}${range.startRow + 1}:${columnLetters(range.endColumn)}${range.endRow + 1}`;
}
function argb(color?: Partial<ExcelJS.Color>): string | undefined {
  return color?.argb ? `#${color.argb.slice(-6)}` : undefined;
}

function cellStyle(cell: ExcelJS.Cell): Record<string, unknown> | undefined {
  const style: Record<string, unknown> = {};
  const font: Record<string, unknown> = {};
  if (cell.font?.name) font.ff = cell.font.name;
  if (cell.font?.size) font.fs = cell.font.size;
  if (cell.font?.bold) font.bl = 1;
  if (cell.font?.italic) font.it = 1;
  if (cell.font?.underline) font.ul = { s: 1 };
  if (cell.font?.strike) font.st = { s: 1 };
  const fontColor = argb(cell.font?.color);
  if (fontColor) font.cl = { rgb: fontColor };
  if (Object.keys(font).length) Object.assign(style, font);
  const fill = cell.fill;
  if (fill?.type === 'pattern' && fill.pattern === 'solid') {
    const bg = argb(fill.fgColor);
    if (bg) style.bg = { rgb: bg };
  }
  if (cell.alignment?.horizontal || cell.alignment?.vertical || cell.alignment?.wrapText) {
    const ht = { left: 1, center: 2, right: 3 } as Record<string, number>;
    const vt = { top: 1, middle: 2, bottom: 3 } as Record<string, number>;
    style.al = {
      ht: cell.alignment.horizontal ? ht[cell.alignment.horizontal] : undefined,
      vt: cell.alignment.vertical ? vt[cell.alignment.vertical] : undefined,
      tb: cell.alignment.wrapText ? 3 : undefined,
    };
  }
  if (cell.numFmt && cell.numFmt !== 'General') style.n = { pattern: cell.numFmt };
  return Object.keys(style).length ? style : undefined;
}

function toSheetCell(cell: ExcelJS.Cell): SheetCell | null {
  const value = cell.value;
  const out: SheetCell = {};
  if (value !== null && typeof value === 'object' && 'formula' in value) {
    out.f = `=${value.formula}`;
    const result = (value as ExcelJS.CellFormulaValue).result;
    if (typeof result === 'number' || typeof result === 'string' || typeof result === 'boolean') {
      out.v = result;
    }
  } else if (value instanceof Date) {
    out.v = value.getTime() / 86_400_000 + 25_569;
    out.t = 2;
    if (!cell.numFmt || cell.numFmt === 'General') out.s = { n: { pattern: 'yyyy-mm-dd' } };
  } else if (typeof value === 'number') {
    out.v = value;
    out.t = 2;
  } else if (typeof value === 'boolean') {
    out.v = value;
    out.t = 3;
  } else if (typeof value === 'string' && value !== '') {
    out.v = value;
    out.t = 1;
  } else if (value !== null && typeof value === 'object' && 'richText' in value) {
    out.v = (value as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join('');
    out.t = 1;
  } else if (value !== null && typeof value === 'object' && 'text' in value) {
    out.v = String((value as ExcelJS.CellHyperlinkValue).text ?? '');
    out.t = 1;
  }
  const style = cellStyle(cell);
  if (style) out.s = { ...(typeof out.s === 'object' ? out.s : {}), ...style };
  return out.v !== undefined || out.f || out.s ? out : null;
}

export async function xlsxToWorkbook(bytes: Buffer, name: string): Promise<SheetWorkbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as ExcelJS.Buffer);
  const sheets: Record<string, SheetWorksheet> = {};
  const sheetOrder: string[] = [];
  wb.eachSheet((ws, index) => {
    const id = `sheet-${index}`;
    sheetOrder.push(id);
    const cellData: SheetWorksheet['cellData'] = {};
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const converted = toSheetCell(cell);
        if (!converted) return;
        const r = String(rowNumber - 1);
        cellData[r] ??= {};
        cellData[r][String(colNumber - 1)] = converted;
      });
    });
    const mergeData = (ws.model.merges ?? []).map((range) => {
      const [start, end] = range.split(':');
      const parse = (ref: string) => {
        const m = /^([A-Z]+)(\d+)$/.exec(ref);
        let col = 0;
        for (const ch of m?.[1] ?? 'A') col = col * 26 + (ch.charCodeAt(0) - 64);
        return { row: Number(m?.[2] ?? 1) - 1, col: col - 1 };
      };
      const s = parse(start);
      const e = parse(end ?? start);
      return { startRow: s.row, startColumn: s.col, endRow: e.row, endColumn: e.col };
    });
    const columnData: SheetWorksheet['columnData'] = {};
    ws.columns?.forEach((col, i) => {
      if (col?.width) columnData[String(i)] = { w: Math.round(col.width * 7) };
      if (col?.hidden) columnData[String(i)] = { ...columnData[String(i)], hd: 1 };
    });
    const rowData: SheetWorksheet['rowData'] = {};
    ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      if (row.height) rowData[String(rowNumber - 1)] = { h: Math.round(row.height * 1.333) };
      if (row.hidden) rowData[String(rowNumber - 1)] = { ...rowData[String(rowNumber - 1)], hd: 1 };
    });
    const view = ws.views?.[0];
    sheets[id] = {
      id,
      name: ws.name,
      hidden: ws.state === 'hidden' ? 1 : ws.state === 'veryHidden' ? 2 : 0,
      rowCount: Math.max(1000, ws.rowCount),
      columnCount: Math.max(26, ws.columnCount),
      cellData,
      mergeData,
      rowData,
      columnData,
      conditionalFormats: (
        (
          ws as unknown as {
            conditionalFormattings?: { ref: string; rules: Record<string, unknown>[] }[];
          }
        ).conditionalFormattings ?? []
      ).flatMap((cf) =>
        cf.rules.map((rule) => ({
          range: parseRange(cf.ref),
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
        range: parseRange(ref),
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
  return {
    definedNames,
    id: `workbook-${Date.now().toString(36)}`,
    name,
    appVersion: '1.7.0',
    locale: 'enUS',
    styles: {},
    sheetOrder,
    sheets,
  };
}

function applyStyle(cell: ExcelJS.Cell, style: Record<string, unknown>) {
  const font: Partial<ExcelJS.Font> = {};
  if (typeof style.ff === 'string') font.name = style.ff;
  if (typeof style.fs === 'number') font.size = style.fs;
  if (style.bl) font.bold = true;
  if (style.it) font.italic = true;
  if (style.ul) font.underline = true;
  if (style.st) font.strike = true;
  const cl = style.cl as { rgb?: string } | undefined;
  if (cl?.rgb) font.color = { argb: `FF${cl.rgb.replace('#', '')}` };
  if (Object.keys(font).length) cell.font = font;
  const bg = style.bg as { rgb?: string } | undefined;
  if (bg?.rgb) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: `FF${bg.rgb.replace('#', '')}` },
    };
  }
  const al = style.al as { ht?: number; vt?: number; tb?: number } | undefined;
  if (al) {
    cell.alignment = {
      horizontal: ({ 1: 'left', 2: 'center', 3: 'right' } as const)[al.ht as 1],
      vertical: ({ 1: 'top', 2: 'middle', 3: 'bottom' } as const)[al.vt as 1],
      wrapText: al.tb === 3,
    };
  }
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) cell.numFmt = n.pattern;
}

export async function workbookToXlsx(workbook: SheetWorkbook): Promise<Buffer> {
  const computed = withComputedValues(workbook);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Dockflow';
  wb.title = workbook.name;
  for (const sheetId of computed.sheetOrder) {
    const sheet = computed.sheets[sheetId];
    if (!sheet) continue;
    const ws = wb.addWorksheet(sheet.name.slice(0, 31) || 'Sheet');
    if (sheet.hidden === 1) ws.state = 'hidden';
    if (sheet.hidden === 2) ws.state = 'veryHidden';
    for (const [colKey, col] of Object.entries(sheet.columnData)) {
      const column = ws.getColumn(Number(colKey) + 1);
      if (col.w) column.width = col.w / 7;
      if (col.hd) column.hidden = true;
    }
    for (const [rowKey, row] of Object.entries(sheet.rowData)) {
      const r = ws.getRow(Number(rowKey) + 1);
      if (row.h) r.height = row.h / 1.333;
      if (row.hd) r.hidden = true;
    }
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, data] of Object.entries(cols)) {
        const cell = ws.getCell(Number(rowKey) + 1, Number(colKey) + 1);
        if (data.f) {
          cell.value = {
            formula: data.f.startsWith('=') ? data.f.slice(1) : data.f,
            result:
              typeof data.v === 'number' ||
              typeof data.v === 'string' ||
              typeof data.v === 'boolean'
                ? data.v
                : undefined,
          };
        } else if (data.v !== undefined && data.v !== null) {
          cell.value = data.v;
        }
        const style =
          typeof data.s === 'object'
            ? data.s
            : typeof data.s === 'string'
              ? (computed.styles[data.s] as Record<string, unknown> | undefined)
              : undefined;
        if (style) applyStyle(cell, style);
      }
    }
    for (const merge of sheet.mergeData) {
      ws.mergeCells(
        `${columnLetters(merge.startColumn)}${merge.startRow + 1}:${columnLetters(merge.endColumn)}${merge.endRow + 1}`,
      );
    }
    for (const rule of sheet.conditionalFormats) {
      if (rule.type === 'duplicate' || rule.type === 'unique') continue;
      ws.addConditionalFormatting({
        ref: rangeRef(rule.range),
        rules: [
          {
            type: rule.type,
            priority: rule.priority,
            operator: rule.operator,
            formulae: rule.formulae,
            text: rule.text,
            rank: rule.rank ?? 10,
            percent: rule.percent ?? false,
            bottom: rule.bottom ?? false,
            aboveAverage: rule.aboveAverage ?? true,
            style: {
              fill: rule.style.bg
                ? {
                    type: 'pattern',
                    pattern: 'solid',
                    bgColor: { argb: `FF${rule.style.bg.replace('#', '')}` },
                  }
                : undefined,
              font:
                rule.style.color || rule.style.bold
                  ? {
                      color: rule.style.color
                        ? { argb: `FF${rule.style.color.replace('#', '')}` }
                        : undefined,
                      bold: rule.style.bold,
                    }
                  : undefined,
            },
          } as never,
        ],
      });
    }
    for (const rule of sheet.dataValidations) {
      if (rule.type === 'any') continue;
      const validation = {
        type: rule.type,
        operator: rule.operator,
        formulae: rule.formulae,
        allowBlank: rule.allowBlank,
        showDropDown: rule.showDropDown,
        promptTitle: rule.promptTitle,
        prompt: rule.prompt,
        errorTitle: rule.errorTitle,
        error: rule.error,
        errorStyle: rule.errorStyle,
      };
      for (let r = rule.range.startRow; r <= rule.range.endRow; r++)
        for (let c = rule.range.startColumn; c <= rule.range.endColumn; c++)
          ws.getCell(r + 1, c + 1).dataValidation = validation as never;
    }
    if (sheet.freeze && (sheet.freeze.xSplit || sheet.freeze.ySplit)) {
      ws.views = [{ state: 'frozen', xSplit: sheet.freeze.xSplit, ySplit: sheet.freeze.ySplit }];
    }
  }
  for (const defined of computed.definedNames) {
    if (!defined.scopeSheetId) wb.definedNames.add(defined.refersTo, defined.name);
  }
  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}
