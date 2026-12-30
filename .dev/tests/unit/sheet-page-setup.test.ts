import { describe, expect, test } from 'bun:test';
import {
  blankWorkbook,
  type SheetWorkbook,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyMarginPreset } from '../../../packages/client/src/lib/apply-margin-preset';
import { copyPageSetup } from '../../../packages/client/src/lib/copy-page-setup';
import { pageSetupInfo } from '../../../packages/client/src/lib/page-setup-info';
import { paperSizeCode } from '../../../packages/client/src/lib/paper-size-code';
import { paperSizeFromCode } from '../../../packages/client/src/lib/paper-size-from-code';
import { renderHeaderFooter } from '../../../packages/client/src/lib/render-header-footer';
import { renderHeaderFooterText } from '../../../packages/client/src/lib/render-header-footer-text';
import { resetPageBreaks } from '../../../packages/client/src/lib/reset-page-breaks';
import { setBackgroundPicture } from '../../../packages/client/src/lib/set-background-picture';
import { setHeaderFooter } from '../../../packages/client/src/lib/set-header-footer';
import { setPageBreak } from '../../../packages/client/src/lib/set-page-break';
import { setPageSetup } from '../../../packages/client/src/lib/set-page-setup';
import { setPrintArea } from '../../../packages/client/src/lib/set-print-area';
import { setPrintTitles } from '../../../packages/client/src/lib/set-print-titles';
import { workbookToXlsx, xlsxToWorkbook } from '../../../packages/server/src/sheet-xlsx';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('PageSetup');
  const sheet = wb.sheets[wb.sheetOrder[0] as string];
  if (!sheet) throw new Error('no sheet');
  sheet.name = 'Data';
  sheet.cellData = { '0': { '0': { v: 'x', t: 1 } } };
  const second = structuredClone(sheet);
  second.id = 'sheet-2';
  second.name = 'Other';
  wb.sheets['sheet-2'] = second;
  wb.sheetOrder.push('sheet-2');
  return wb;
}

const sheetOf = (wb: SheetWorkbook, index = 0) =>
  wb.sheets[wb.sheetOrder[index] as string] as NonNullable<SheetWorkbook['sheets'][string]>;

describe('sheet page setup', () => {
  test('defaults are Excel normal portrait letter; old saves parse', () => {
    const info = pageSetupInfo(workbook());
    expect(info.setup.orientation).toBe('portrait');
    expect(info.setup.paperSize).toBe('letter');
    expect(info.setup.margins.left).toBe(0.7);
    expect(info.summary).toContain('Letter');
    const legacy = workbook() as unknown as Record<string, unknown>;
    const sheets = legacy.sheets as Record<string, Record<string, unknown>>;
    for (const sheet of Object.values(sheets)) delete sheet.pageSetup;
    const parsed = sheetWorkbookSchema.parse(legacy);
    expect(sheetOf(parsed).pageSetup.paperSize).toBe('letter');
  });

  test('margin presets and custom margins with validation', () => {
    const wide = applyMarginPreset(workbook(), { preset: 'wide' }).workbook;
    expect(sheetOf(wide).pageSetup.margins).toMatchObject({ left: 1, header: 0.5 });
    const narrow = applyMarginPreset(workbook(), { preset: 'narrow' }).workbook;
    expect(sheetOf(narrow).pageSetup.margins.left).toBe(0.25);
    const custom = setPageSetup(workbook(), { patch: { margins: { left: 0.5 } } }).workbook;
    expect(sheetOf(custom).pageSetup.margins.left).toBe(0.5);
    expect(sheetOf(custom).pageSetup.margins.right).toBe(0.7);
    expect(() => setPageSetup(workbook(), { patch: { margins: { header: 2 } } })).toThrow(
      /Header margin/,
    );
    expect(() => setPageSetup(workbook(), { patch: { margins: { left: -1 } } })).toThrow();
  });

  test('orientation, paper, scaling, page order, first page, sheet properties', () => {
    const { workbook: wb } = setPageSetup(workbook(), {
      patch: {
        orientation: 'landscape',
        paperSize: 'a4',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        pageOrder: 'overThenDown',
        firstPageNumber: 5,
        printGridlines: true,
        printHeadings: true,
        blackAndWhite: true,
        draft: true,
        comments: 'atEnd',
        errors: 'dash',
        horizontalCentered: true,
        showGridLines: false,
        showHeadings: false,
      },
    });
    const setup = sheetOf(wb).pageSetup;
    expect(setup).toMatchObject({
      orientation: 'landscape',
      paperSize: 'a4',
      fitToPage: true,
      fitToWidth: 1,
      pageOrder: 'overThenDown',
      firstPageNumber: 5,
      comments: 'atEnd',
      errors: 'dash',
      showGridLines: false,
    });
    expect(pageSetupInfo(wb).summary).toBe('A4 landscape, fit 1×∞');
    const scaled = setPageSetup(wb, { patch: { fitToPage: false, scale: 85 } }).workbook;
    expect(pageSetupInfo(scaled).summary).toContain('85%');
    expect(() => setPageSetup(workbook(), { patch: { scale: 5 } })).toThrow(/Scale/);
    expect(paperSizeCode('a4')).toBe(9);
    expect(paperSizeFromCode(5)).toBe('legal');
    expect(paperSizeFromCode(999)).toBe('letter');
  });

  test('print area multiple ranges, clear, invalid refused', () => {
    const { workbook: wb, printAreaRefs } = setPrintArea(workbook(), {
      ranges: ['A1:B2', 'D1:E2'],
    });
    expect(printAreaRefs).toEqual(['A1:B2', 'D1:E2']);
    expect(sheetOf(wb).pageSetup.printArea).toHaveLength(2);
    expect(setPrintArea(wb, {}).printAreaRefs).toEqual([]);
    expect(() => setPrintArea(workbook(), { ranges: ['nope'] })).toThrow(/Invalid print area/);
    expect(() => setPrintArea(workbook(), { ranges: ['A:A'] })).toThrow(/bounded/);
  });

  test('print titles rows and columns set/clear independently', () => {
    const { workbook: wb } = setPrintTitles(workbook(), { rows: '1:2', columns: 'A:B' });
    expect(sheetOf(wb).pageSetup.printTitles).toEqual({
      rows: { start: 0, end: 1 },
      columns: { start: 0, end: 1 },
    });
    const cleared = setPrintTitles(wb, { rows: null }).workbook;
    expect(sheetOf(cleared).pageSetup.printTitles.rows).toBeUndefined();
    expect(sheetOf(cleared).pageSetup.printTitles.columns).toEqual({ start: 0, end: 1 });
    expect(() => setPrintTitles(workbook(), { rows: 'A1' })).toThrow(/repeat rows/);
  });

  test('manual row/column breaks insert, remove, reset', () => {
    let wb = setPageBreak(workbook(), { axis: 'rows', index: 10 }).workbook;
    wb = setPageBreak(wb, { axis: 'rows', index: 10 }).workbook;
    wb = setPageBreak(wb, { axis: 'columns', index: 3 }).workbook;
    expect(sheetOf(wb).outline.rowBreaks).toEqual([10]);
    expect(sheetOf(wb).pageSetup.columnBreaks).toEqual([3]);
    wb = setPageBreak(wb, { axis: 'rows', index: 10, present: false }).workbook;
    expect(sheetOf(wb).outline.rowBreaks).toEqual([]);
    const reset = resetPageBreaks(wb);
    expect(reset.removed).toBe(1);
    expect(sheetOf(reset.workbook).pageSetup.columnBreaks).toEqual([]);
    expect(() => setPageBreak(workbook(), { axis: 'rows', index: 0 })).toThrow();
  });

  test('header/footer codes render sections, picture and font codes', () => {
    const rendered = renderHeaderFooterText(
      '&L&F&CPage &P of &N&R&D &T &A && &"Calibri,Bold"&12&KFF0000&G',
      { page: 2, pages: 7, date: '2026-12-28T09:05:00', fileName: 'Book.xlsx', sheetName: 'Data' },
    );
    expect(rendered.left).toBe('Book.xlsx');
    expect(rendered.center).toBe('Page 2 of 7');
    expect(rendered.right).toBe('2026-12-28 09:05 Data & ');
    expect(rendered.hasPicture).toBe(true);
  });

  test('different first/odd-even header selection', () => {
    let wb = setHeaderFooter(workbook(), {
      patch: {
        oddHeader: 'odd',
        evenHeader: 'even',
        firstHeader: 'first',
        differentFirst: true,
        differentOddEven: true,
      },
    }).workbook;
    wb = setPageSetup(wb, { patch: { firstPageNumber: 1 } }).workbook;
    expect(renderHeaderFooter(wb, { page: 1, pages: 3 }).header.center).toBe('first');
    expect(renderHeaderFooter(wb, { page: 2, pages: 3 }).header.center).toBe('even');
    expect(renderHeaderFooter(wb, { page: 3, pages: 3 }).header.center).toBe('odd');
  });

  test('copy page setup to named sheets and to all others', () => {
    let wb = setPageSetup(workbook(), {
      patch: { orientation: 'landscape', paperSize: 'legal' },
    }).workbook;
    wb = setPrintArea(wb, { ranges: ['A1:C3'] }).workbook;
    wb = setPageBreak(wb, { axis: 'rows', index: 4 }).workbook;
    const named = copyPageSetup(wb, { toSheetNames: ['Other'] });
    expect(named.copiedTo).toEqual(['Other']);
    expect(sheetOf(named.workbook, 1).pageSetup.orientation).toBe('landscape');
    expect(sheetOf(named.workbook, 1).pageSetup.printArea).toHaveLength(1);
    expect(sheetOf(named.workbook, 1).outline.rowBreaks).toEqual([4]);
    expect(copyPageSetup(wb, {}).copiedTo).toEqual(['Other']);
    expect(() => copyPageSetup(wb, { toSheetNames: ['Missing'] })).toThrow(/not found/);
  });

  test('background picture set, readout, copy, clear; bad bytes refused', () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const set = setBackgroundPicture(workbook(), {
      picture: { name: 'tile.png', mediaType: 'image/png', dataBase64: png },
    });
    expect(set.backgroundPicture).toMatchObject({ name: 'tile.png', mediaType: 'image/png' });
    expect(set.backgroundPicture?.bytes).toBeGreaterThan(0);
    expect(pageSetupInfo(set.workbook).backgroundPicture?.name).toBe('tile.png');
    expect(sheetOf(set.workbook).pageSetup.backgroundPicture?.dataBase64).toBe(png);
    const copied = copyPageSetup(set.workbook, {});
    expect(sheetOf(copied.workbook, 1).pageSetup.backgroundPicture?.name).toBe('tile.png');
    const cleared = setBackgroundPicture(set.workbook, { picture: null });
    expect(cleared.backgroundPicture).toBeNull();
    expect(sheetOf(cleared.workbook).pageSetup.backgroundPicture).toBeUndefined();
    expect(pageSetupInfo(cleared.workbook).backgroundPicture).toBeUndefined();
    // JPEG magic declared as PNG, and non-base64, are refused by name.
    expect(() =>
      setBackgroundPicture(workbook(), {
        picture: { name: 'x.png', mediaType: 'image/png', dataBase64: '/9j/4AAQ' },
      }),
    ).toThrow(/do not match image\/png/);
    expect(() =>
      setBackgroundPicture(workbook(), {
        picture: { name: 'x.png', mediaType: 'image/png', dataBase64: 'not base64!' },
      }),
    ).toThrow(/not valid base64/);
    const parsed = sheetWorkbookSchema.parse(set.workbook);
    expect(sheetOf(parsed).pageSetup.backgroundPicture?.name).toBe('tile.png');
  });

  test('background picture xlsx round-trip writes picture part and reimports', async () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    let wb = setBackgroundPicture(workbook(), {
      picture: { name: 'tile.png', mediaType: 'image/png', dataBase64: png },
    }).workbook;
    wb = copyPageSetup(wb, {}).workbook;
    const bytes = await workbookToXlsx(wb);
    // Zip entry names ride the central directory in plain text: one
    // deduped media part plus per-sheet relationship parts.
    const directory = bytes.toString('latin1');
    expect(directory).toContain('xl/media/background1.png');
    expect(directory).toContain('xl/worksheets/_rels/sheet1.xml.rels');
    expect(directory).toContain('xl/worksheets/_rels/sheet2.xml.rels');
    const back = await xlsxToWorkbook(bytes, 'Background');
    const first = back.sheets[back.sheetOrder[0] as string];
    const second = back.sheets[back.sheetOrder[1] as string];
    expect(first?.pageSetup.backgroundPicture?.mediaType).toBe('image/png');
    expect(first?.pageSetup.backgroundPicture?.dataBase64).toBe(png);
    expect(second?.pageSetup.backgroundPicture?.dataBase64).toBe(png);
  });
});
