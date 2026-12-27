import ExcelJS from 'exceljs';
import { columnLetters, type SheetWorkbook } from '../../lib/sheet-model';
import { withComputedValues } from '../sheet-calc';
import { applySheetStyleToExcelCell } from './apply-sheet-style-to-excel-cell';
import { cellRangeRef } from './cell-range-ref';

export async function workbookToXlsx(workbook: SheetWorkbook): Promise<Buffer> {
  const computed = withComputedValues(workbook);
  const wb = new ExcelJS.Workbook();
  const p = workbook.properties;
  wb.creator = p.author ?? 'Dockflow';
  wb.lastModifiedBy = p.lastModifiedBy ?? p.author ?? 'Dockflow';
  wb.title = p.title ?? workbook.name;
  if (p.tags) wb.keywords = p.tags;
  if (p.category) wb.category = p.category;
  if (p.comments) wb.description = p.comments;
  if (p.subject) wb.subject = p.subject;
  if (p.company) wb.company = p.company;
  if (p.manager) wb.manager = p.manager;
  if (p.status) (wb as { contentStatus?: string }).contentStatus = p.status;
  if (p.language) (wb as { language?: string }).language = p.language;
  for (const sheetId of computed.sheetOrder) {
    const sheet = computed.sheets[sheetId];
    if (!sheet) continue;
    const ws = wb.addWorksheet(sheet.name.slice(0, 31) || 'Sheet');
    if (sheet.hidden === 1) ws.state = 'hidden';
    if (sheet.hidden === 2) ws.state = 'veryHidden';
    if (sheet.tabColor) {
      const hex = sheet.tabColor.replace('#', '');
      ws.properties.tabColor = { argb: hex.length === 6 ? `FF${hex}` : hex };
    }
    // Bound Tables (slice 13): addTable first so the cell pass below
    // overwrites values/styles with the workbook's own (incl. totals
    // formulas ExcelJS cannot express for column 1).
    for (const table of sheet.tables ?? []) {
      const dataStart = table.range.startRow + (table.headerRow ? 1 : 0);
      const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
      const rows: unknown[][] = [];
      for (let r = dataStart; r <= dataEnd; r++) {
        rows.push(
          table.columns.map((_, i) => {
            const cell = sheet.cellData[String(r)]?.[String(table.range.startColumn + i)];
            return cell?.v ?? null;
          }),
        );
      }
      const themeMatch = /^(light|medium|dark)-(\d+)$/.exec(table.styleId);
      ws.addTable({
        name: table.name,
        ref: `${columnLetters(table.range.startColumn)}${table.range.startRow + 1}`,
        headerRow: table.headerRow,
        totalsRow: table.totalRow,
        style: {
          theme: themeMatch
            ? `TableStyle${themeMatch[1] === 'light' ? 'Light' : themeMatch[1] === 'dark' ? 'Dark' : 'Medium'}${themeMatch[2]}`
            : 'TableStyleMedium2',
          showRowStripes: table.options.bandedRows,
          showColumnStripes: table.options.bandedColumns,
          showFirstColumn: table.options.firstColumn,
          showLastColumn: table.options.lastColumn,
        },
        columns: table.columns.map((column) => ({
          name: column.name,
          filterButton: table.options.filterButtons,
          totalsRowLabel: column.totalLabel,
          totalsRowFunction:
            column.totalFunction && column.totalFunction !== 'custom'
              ? column.totalFunction
              : column.totalFunction === 'custom'
                ? 'custom'
                : 'none',
          totalsRowFormula: column.totalFormula,
        })) as never,
        rows: rows as never,
      });
    }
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
    // Outline groups + page breaks (slice 14).
    const outline = sheet.outline;
    if (outline) {
      ws.properties.outlineProperties = {
        summaryBelow: outline.summaryBelow,
        summaryRight: outline.summaryRight,
      };
      for (const [rowKey, level] of Object.entries(outline.rowLevels)) {
        ws.getRow(Number(rowKey) + 1).outlineLevel = level;
      }
      for (const [colKey, level] of Object.entries(outline.columnLevels)) {
        ws.getColumn(Number(colKey) + 1).outlineLevel = level;
      }
      // Break before 0-based row r = page break after Excel row r.
      for (const row of outline.rowBreaks) {
        if (row > 0) ws.getRow(row).addPageBreak();
      }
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
        if (style) applySheetStyleToExcelCell(cell, style);
      }
    }
    // Inserted hyperlinks (slice 15): ExcelJS hyperlink values;
    // internal place links use the #Sheet!A1 form.
    for (const link of sheet.hyperlinks ?? []) {
      const target =
        link.kind === 'place'
          ? `#${link.target}`
          : link.location
            ? `${link.target}#${link.location}`
            : link.target;
      for (let r = link.range.startRow; r <= link.range.endRow; r++) {
        for (let c = link.range.startColumn; c <= link.range.endColumn; c++) {
          const data = sheet.cellData[String(r)]?.[String(c)];
          if (data?.f) continue;
          const cell = ws.getCell(r + 1, c + 1);
          cell.value = {
            text: String(data?.v ?? link.display ?? link.target),
            hyperlink: target,
            ...(link.tooltip ? { tooltip: link.tooltip } : {}),
          };
        }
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
        ref: cellRangeRef(rule.range),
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
