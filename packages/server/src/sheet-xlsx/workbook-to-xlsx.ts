import { formatA1Range } from '@dockflow/client/lib/format-a1-range';
import { paperSizeCode } from '@dockflow/client/lib/paper-size-code';
import { printTitlesRefs } from '@dockflow/client/lib/print-titles-refs';
import { themeToXml } from '@dockflow/client/lib/theme-to-xml';
import {
  columnLetters,
  defaultCalculation,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { withComputedValues } from '../sheet-calc';
import { applySheetStyleToExcelCell } from './apply-sheet-style-to-excel-cell';
import { cellRangeRef } from './cell-range-ref';
import { injectCellStylesIntoXlsx } from './inject-cell-styles-into-xlsx';

type TableStyleTheme = NonNullable<ExcelJS.TableStyleProperties['theme']>;

/** Sheet table styleId (`light|medium|dark-<n>`) -> Excel built-in
 * table style name, clamped to the styles Excel actually defines
 * (Light 1-21, Medium 1-28, Dark 1-11). */
function tableStyleTheme(styleId: string): TableStyleTheme {
  const match = /^(light|medium|dark)-(\d+)$/.exec(styleId);
  if (!match) return 'TableStyleMedium2';
  const limits = { light: 21, medium: 28, dark: 11 } as const;
  const family = match[1] as keyof typeof limits;
  const index = Math.min(Math.max(Number(match[2]), 1), limits[family]);
  const name = family === 'light' ? 'Light' : family === 'dark' ? 'Dark' : 'Medium';
  return `TableStyle${name}${index}` as TableStyleTheme;
}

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
      ws.addTable({
        name: table.name,
        ref: `${columnLetters(table.range.startColumn)}${table.range.startRow + 1}`,
        headerRow: table.headerRow,
        totalsRow: table.totalRow,
        style: {
          theme: tableStyleTheme(table.styleId),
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
    // Page setup + scale to fit (slice 16).
    const setup = sheet.pageSetup;
    if (setup) {
      const titles = printTitlesRefs(setup);
      ws.pageSetup = {
        orientation: setup.orientation,
        paperSize: paperSizeCode(setup.paperSize) as never,
        fitToPage: setup.fitToPage,
        fitToWidth: setup.fitToWidth,
        fitToHeight: setup.fitToHeight,
        scale: setup.scale,
        pageOrder: setup.pageOrder,
        margins: setup.margins,
        blackAndWhite: setup.blackAndWhite,
        draft: setup.draft,
        cellComments: setup.comments === 'none' ? 'None' : setup.comments,
        errors: setup.errors === 'na' ? 'NA' : setup.errors,
        showGridLines: setup.printGridlines,
        showRowColHeaders: setup.printHeadings,
        horizontalCentered: setup.horizontalCentered,
        verticalCentered: setup.verticalCentered,
        ...(setup.firstPageNumber !== undefined ? { firstPageNumber: setup.firstPageNumber } : {}),
        ...(setup.printArea.length
          ? { printArea: setup.printArea.map(formatA1Range).join(',') }
          : {}),
        ...(titles.rows ? { printTitlesRow: titles.rows } : {}),
        ...(titles.columns ? { printTitlesColumn: titles.columns } : {}),
      } as never;
      const hf = setup.headerFooter;
      ws.headerFooter = {
        differentFirst: hf.differentFirst,
        differentOddEven: hf.differentOddEven,
        oddHeader: hf.oddHeader || null,
        oddFooter: hf.oddFooter || null,
        evenHeader: hf.evenHeader || null,
        evenFooter: hf.evenFooter || null,
        firstHeader: hf.firstHeader || null,
        firstFooter: hf.firstFooter || null,
      } as never;
      // Column breaks are injected into the sheet XML below;
      // ExcelJS has no colBreaks writer.
    }
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, data] of Object.entries(cols)) {
        const cell = ws.getCell(Number(rowKey) + 1, Number(colKey) + 1);
        if (data.f) {
          cell.value = {
            formula: data.f.startsWith('=') ? data.f.slice(1) : data.f,
            ...(typeof data.v === 'number' ||
            typeof data.v === 'string' ||
            typeof data.v === 'boolean'
              ? { result: data.v }
              : {}),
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
    const viewToggles = setup
      ? { showGridLines: setup.showGridLines, showRowColHeaders: setup.showHeadings }
      : {};
    // Slice 23: per-sheet zoom + workbook view mode ride the sheetView.
    const zoom = workbook.view?.zooms?.[sheetId];
    const viewExtras = {
      ...(zoom && zoom !== 100 ? { zoomScale: zoom } : {}),
      ...(workbook.view?.mode && workbook.view.mode !== 'normal'
        ? { view: workbook.view.mode }
        : {}),
    };
    if (sheet.freeze && (sheet.freeze.xSplit || sheet.freeze.ySplit)) {
      ws.views = [
        {
          state: 'frozen',
          xSplit: sheet.freeze.xSplit,
          ySplit: sheet.freeze.ySplit,
          ...viewToggles,
          ...viewExtras,
        } as never,
      ];
    } else if (
      (setup && (!setup.showGridLines || !setup.showHeadings)) ||
      Object.keys(viewExtras).length
    ) {
      ws.views = [{ state: 'normal', ...viewToggles, ...viewExtras } as never];
    }
  }
  for (const defined of computed.definedNames) {
    if (!defined.scopeSheetId) wb.definedNames.add(defined.refersTo, defined.name);
  }
  const buffer = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  const withPageSetup = await postProcessPageSetup(computed, buffer);
  return injectCellStylesIntoXlsx(withPageSetup, computed);
}

/**
 * ExcelJS writes rowBreaks but has no colBreaks writer and mangles
 * multi-range print areas, so both (slice 16) are fixed in the zip:
 * column breaks are injected into each sheet XML:
 * <colBreaks><brk id="c" max="16383" man="1"/></colBreaks> where id
 * is the 0-based column the break precedes. Placement follows the
 * CT_Worksheet sequence (after rowBreaks/headerFooter/pageSetup,
 * before drawing/extLst).
 */
async function postProcessPageSetup(workbook: SheetWorkbook, buffer: Buffer): Promise<Buffer> {
  const breaksBySheet = workbook.sheetOrder.map(
    (id) => workbook.sheets[id]?.pageSetup?.columnBreaks ?? [],
  );
  const multiPrintArea = workbook.sheetOrder.some(
    (id) => (workbook.sheets[id]?.pageSetup?.printArea.length ?? 0) > 1,
  );
  const zip = await JSZip.loadAsync(buffer);
  // Workbook theme (slice 17): ExcelJS writes its default theme part;
  // overwrite it with ours (content type + rel already present).
  if (workbook.theme) zip.file('xl/theme/theme1.xml', themeToXml(workbook.theme));
  // Calculation options (slice 19): calcPr + workbookPr date1904.
  {
    const calc = { ...defaultCalculation(), ...(workbook.calculation ?? {}) };
    const calcMode =
      calc.mode === 'manual'
        ? 'manual'
        : calc.mode === 'autoExceptDataTables'
          ? 'autoNoTable'
          : 'auto';
    const calcPr =
      `<calcPr calcId="191029" calcMode="${calcMode}"` +
      (calc.fullCalcOnLoad ? ' fullCalcOnLoad="1"' : '') +
      (calc.iterate
        ? ` iterateCount="${calc.maxIterations}" refMode="A1" iterate="1" iterateDelta="${calc.maxChange}"`
        : '') +
      '/>';
    let xml = await zip.file('xl/workbook.xml')?.async('string');
    if (xml) {
      xml = /<calcPr\b[^>]*\/>/.test(xml)
        ? xml.replace(/<calcPr\b[^>]*\/>/, calcPr)
        : xml.replace('</workbook>', `${calcPr}</workbook>`);
      if (/<workbookPr\b[^>]*\/>/.test(xml))
        xml = xml.replace(
          /<workbookPr\b([^>]*)\/>/,
          (_m, attrs: string) =>
            `<workbookPr${attrs.replace(/\s*date1904="[^"]*"/, '')}${calc.date1904 ? ' date1904="1"' : ''}/>`,
        );
      else if (calc.date1904)
        xml = xml.replace(/(<workbook[^>]*>)/, '$1<workbookPr date1904="1"/>');
      zip.file('xl/workbook.xml', xml);
    }
  }
  const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
  if (!workbookXml || !relsXml) return buffer;
  const targets = new Map<string, string>();
  for (const match of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g))
    targets.set(match[1] as string, match[2] as string);
  const sheetTargets = [...workbookXml.matchAll(/<sheet[^>]*r:id="([^"]+)"/g)].map(
    (match) => targets.get(match[1] as string) ?? '',
  );
  for (const [index, breaks] of breaksBySheet.entries()) {
    if (!breaks.length) continue;
    const target = sheetTargets[index] ?? '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    const xml = await zip.file(path)?.async('string');
    if (!xml || xml.includes('<colBreaks')) continue;
    const element =
      `<colBreaks count="${breaks.length}">` +
      breaks.map((column) => `<brk id="${column}" max="16383" man="1"/>`).join('') +
      '</colBreaks>';
    const anchor =
      xml.indexOf('<drawing') !== -1
        ? xml.indexOf('<drawing')
        : xml.indexOf('<extLst') !== -1
          ? xml.indexOf('<extLst')
          : xml.indexOf('</worksheet>');
    if (anchor === -1) continue;
    zip.file(path, xml.slice(0, anchor) + element + xml.slice(anchor));
  }
  // ExcelJS mangles multi-range print areas ('Sheet'!$A1:$B2,D1);
  // rewrite the Print_Area defined name per sheet properly.
  if (multiPrintArea) {
    let xml = await zip.file('xl/workbook.xml')?.async('string');
    if (xml) {
      const escapeXml = (text: string) =>
        text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      workbook.sheetOrder.forEach((id, index) => {
        const sheet = workbook.sheets[id];
        const ranges = sheet?.pageSetup?.printArea ?? [];
        if (!sheet || ranges.length < 2) return;
        const quoted = `'${sheet.name.slice(0, 31).replace(/'/g, "''")}'`;
        const value = ranges
          .map((range) => `${quoted}!${formatA1Range(range).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}`)
          .join(',');
        const pattern = new RegExp(
          `<definedName name="_xlnm.Print_Area" localSheetId="${index}">[^<]*</definedName>`,
        );
        const element =
          `<definedName name="_xlnm.Print_Area" localSheetId="${index}">` +
          `${escapeXml(value)}</definedName>`;
        xml = pattern.test(xml as string)
          ? (xml as string).replace(pattern, element)
          : (xml as string).replace('</definedNames>', `${element}</definedNames>`);
      });
      zip.file('xl/workbook.xml', xml);
    }
  }
  // View mode (slice 23): ExcelJS drops sheetView/@view, inject it.
  const viewMode = workbook.view?.mode;
  if (viewMode && viewMode !== 'normal') {
    for (const target of sheetTargets) {
      const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
      const xml = await zip.file(path)?.async('string');
      if (!xml) continue;
      zip.file(
        path,
        /<sheetView\b[^>]*\bview="/.test(xml)
          ? xml.replace(/(<sheetView\b[^>]*\bview=")[^"]*(")/, `$1${viewMode}$2`)
          : xml.replace(/<sheetView\b/, `<sheetView view="${viewMode}"`),
      );
    }
  }
  // Background pictures (Page Layout > Background, screen only):
  // ExcelJS has no worksheet <picture> writer, so each picture is
  // added as an xl/media part + image relationship + <picture r:id>
  // (CT_Worksheet order: after drawing, before oleObjects/tableParts).
  const pictures = workbook.sheetOrder.map(
    (id) => workbook.sheets[id]?.pageSetup?.backgroundPicture,
  );
  if (pictures.some(Boolean)) {
    const extensions = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/gif': 'gif',
      'image/bmp': 'bmp',
    } as const;
    const mediaByData = new Map<string, string>();
    let mediaCounter = 0;
    const usedMedia = new Set(Object.keys(zip.files));
    for (const [index, picture] of pictures.entries()) {
      if (!picture) continue;
      const target = sheetTargets[index] ?? '';
      const sheetPath = target.startsWith('/')
        ? target.slice(1)
        : `xl/${target.replace(/^\.\//, '')}`;
      const sheetXml = await zip.file(sheetPath)?.async('string');
      if (!sheetXml || sheetXml.includes('<picture')) continue;
      const ext = extensions[picture.mediaType];
      let mediaName = mediaByData.get(picture.dataBase64);
      if (!mediaName) {
        do {
          mediaCounter++;
          mediaName = `background${mediaCounter}.${ext}`;
        } while (usedMedia.has(`xl/media/${mediaName}`));
        usedMedia.add(`xl/media/${mediaName}`);
        mediaByData.set(picture.dataBase64, mediaName);
        zip.file(`xl/media/${mediaName}`, Buffer.from(picture.dataBase64, 'base64'));
        const contentTypes = await zip.file('[Content_Types].xml')?.async('string');
        if (contentTypes && !contentTypes.includes(`Extension="${ext}"`))
          zip.file(
            '[Content_Types].xml',
            contentTypes.replace(
              '</Types>',
              `<Default Extension="${ext}" ContentType="${picture.mediaType}"/></Types>`,
            ),
          );
      }
      const slash = sheetPath.lastIndexOf('/');
      const relsPath = `${sheetPath.slice(0, slash)}/_rels/${sheetPath.slice(slash + 1)}.rels`;
      const existingRels = await zip.file(relsPath)?.async('string');
      let relId = 'rIdBackground';
      for (let n = 1; existingRels?.includes(`Id="${relId}"`); n++) relId = `rIdBackground${n}`;
      const relationship =
        `<Relationship Id="${relId}" ` +
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" ' +
        `Target="../media/${mediaName}"/>`;
      zip.file(
        relsPath,
        existingRels
          ? existingRels.replace('</Relationships>', `${relationship}</Relationships>`)
          : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
              '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
              `${relationship}</Relationships>`,
      );
      const anchor = [
        '<oleObjects',
        '<controls',
        '<webPublishItems',
        '<tableParts',
        '<extLst',
        '</worksheet>',
      ]
        .map((tag) => sheetXml.indexOf(tag))
        .filter((at) => at !== -1)
        .sort((a, b) => a - b)[0];
      if (anchor === undefined) continue;
      zip.file(
        sheetPath,
        `${sheetXml.slice(0, anchor)}<picture r:id="${relId}"/>${sheetXml.slice(anchor)}`,
      );
    }
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}
