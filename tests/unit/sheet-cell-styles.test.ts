import { describe, expect, test } from 'bun:test';
import {
  applyCellStyle,
  builtinCellStyles,
  cellStyleFromSelection,
  deleteCellStyle,
  duplicateCellStyle,
  isValidCellStyleName,
  listCellStyles,
  mergeCellStyles,
  upsertCellStyle,
} from '../../src/lib/sheet-cell-styles';
import { applyCellFormat } from '../../src/lib/sheet-format';
import { blankWorkbook, type SheetWorkbook, sheetWorkbookSchema } from '../../src/lib/sheet-model';

function seeded(): SheetWorkbook {
  const workbook = blankWorkbook('Styles');
  const sheet = workbook.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
  sheet.cellData = {
    '0': { '0': { v: 'Head', t: 1 }, '1': { v: 1234.5, t: 2 } },
    '1': { '0': { v: 'x', t: 1 }, '1': { v: 0.25, t: 2 } },
  };
  return workbook;
}
function styleOf(workbook: SheetWorkbook, row: number, column: number) {
  return workbook.sheets['sheet-1']?.cellData[String(row)]?.[String(column)]?.s as
    | Record<string, unknown>
    | undefined;
}

describe('sheet cell styles engine', () => {
  test('catalogue completeness', () => {
    const names = builtinCellStyles().map((s) => s.name);
    for (const name of [
      'Normal',
      'Good',
      'Bad',
      'Neutral',
      'Input',
      'Calculation',
      'Check Cell',
      'Linked Cell',
      'Heading 1',
      'Heading 2',
      'Heading 3',
      'Heading 4',
      'Title',
      'Total',
      'Accent1',
      'Accent6',
      'Accent1 20%',
      'Accent6 60%',
      'Currency',
      'Percent',
      'Comma',
    ]) {
      expect(names).toContain(name);
    }
    expect(new Set(names).size).toBe(names.length);
    expect(listCellStyles(seeded()).length).toBe(names.length);
  });

  test('apply materialises format + assignment; Normal clears first', () => {
    const applied = applyCellStyle(seeded(), { range: 'A1:B1', styleName: 'Good' });
    expect(applied.applied).toBe(2);
    expect(styleOf(applied.workbook, 0, 0)?.bg).toEqual({ rgb: '#c6efce' });
    expect(styleOf(applied.workbook, 0, 0)?.cl).toEqual({ rgb: '#006100' });
    expect(applied.workbook.cellStyleAssignments['sheet-1']).toEqual({
      '0,0': 'Good',
      '0,1': 'Good',
    });
    expect(applied.workbook.cellStyles.map((s) => s.name)).toContain('Good');
    const normal = applyCellStyle(applied.workbook, { range: 'A1', styleName: 'Normal' });
    expect(styleOf(normal.workbook, 0, 0)?.bg).toBeUndefined();
    expect(normal.workbook.cellStyleAssignments['sheet-1']?.['0,0']).toBe('Normal');
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: 'Nope' })).toThrow();
  });

  test('modify re-applies to assigned cells only', () => {
    const applied = applyCellStyle(seeded(), { range: 'A1', styleName: 'Good' }).workbook;
    const modified = upsertCellStyle(applied, {
      name: 'Good',
      format: { fontColor: '#111111', fillColor: '#222222', bold: true },
    });
    expect(modified.created).toBe(false);
    expect(modified.reapplied).toBe(1);
    expect(styleOf(modified.workbook, 0, 0)?.bg).toEqual({ rgb: '#222222' });
    expect(styleOf(modified.workbook, 0, 0)?.bl).toBe(1);
    expect(styleOf(modified.workbook, 0, 1)).toBeUndefined();
    expect(listCellStyles(modified.workbook).find((s) => s.name === 'Good')?.format.fillColor).toBe(
      '#222222',
    );
  });

  test('create, duplicate uniquified, delete keeps direct formatting', () => {
    const created = upsertCellStyle(seeded(), {
      name: 'Mine',
      format: { fillColor: '#abcdef', bold: true },
      protection: { locked: false, hidden: true },
    });
    expect(created.created).toBe(true);
    const applied = applyCellStyle(created.workbook, { range: 'B2', styleName: 'Mine' }).workbook;
    const dup = duplicateCellStyle(applied, { sourceName: 'Mine' });
    expect(dup.name).toBe('Mine Copy');
    const dup2 = duplicateCellStyle(dup.workbook, { sourceName: 'Mine', name: 'Mine Copy' });
    expect(dup2.name).toBe('Mine Copy 2');
    const deleted = deleteCellStyle(applied, { name: 'Mine' });
    expect(deleted.unassigned).toBe(1);
    expect(styleOf(deleted.workbook, 1, 1)?.bg).toEqual({ rgb: '#abcdef' });
    expect(listCellStyles(deleted.workbook).map((s) => s.name)).not.toContain('Mine');
  });

  test('delete built-in tombstones it; Normal delete refused', () => {
    const deleted = deleteCellStyle(seeded(), { name: 'Bad' });
    expect(listCellStyles(deleted.workbook).map((s) => s.name)).not.toContain('Bad');
    const restored = upsertCellStyle(deleted.workbook, {
      name: 'Bad',
      format: { fillColor: '#ff0000' },
    });
    expect(listCellStyles(restored.workbook).map((s) => s.name)).toContain('Bad');
    expect(() => deleteCellStyle(seeded(), { name: 'Normal' })).toThrow();
    expect(() => deleteCellStyle(seeded(), { name: 'Nope' })).toThrow();
  });

  test('new style from selection captures format + protection', () => {
    const formatted = applyCellFormat(seeded(), {
      range: 'A1',
      format: {
        fontFamily: 'Georgia',
        fontSize: 14,
        bold: true,
        italic: true,
        underline: 'double',
        fontColor: '#112233',
        fillColor: '#445566',
        border: { preset: 'all', style: 'medium', color: '#778899' },
        horizontal: 'center',
        vertical: 'middle',
        wrap: true,
        numberFormat: '0.00%',
      },
    }).workbook;
    const created = cellStyleFromSelection(formatted, {
      range: 'A1:B1',
      name: 'From A1',
      protection: { locked: false, hidden: true },
    });
    expect(created.style.format).toMatchObject({
      fontFamily: 'Georgia',
      fontSize: 14,
      bold: true,
      italic: true,
      underline: 'double',
      fontColor: '#112233',
      fillColor: '#445566',
      horizontal: 'center',
      vertical: 'middle',
      wrap: true,
      numberFormat: '0.00%',
    });
    expect(created.style.format.border?.edges).toEqual({
      top: true,
      right: true,
      bottom: true,
      left: true,
    });
    expect(created.style.format.border?.style).toBe('medium');
    expect(created.style.protection).toEqual({ locked: false, hidden: true });
    expect(created.workbook.cellStyleAssignments['sheet-1']?.['0,0']).toBe('From A1');
    expect(() =>
      cellStyleFromSelection(created.workbook, { range: 'A1', name: 'From A1' }),
    ).toThrow();
  });

  test('merge skip / overwrite / rename conflict outcomes', () => {
    const source = upsertCellStyle(seeded(), {
      name: 'Shared',
      format: { fillColor: '#101010' },
    }).workbook;
    const source2 = upsertCellStyle(source, {
      name: 'Only Source',
      format: { fillColor: '#202020' },
    }).workbook;
    const target = applyCellStyle(
      upsertCellStyle(seeded(), { name: 'Shared', format: { fillColor: '#999999' } }).workbook,
      { range: 'A1', styleName: 'Shared' },
    ).workbook;

    const skipped = mergeCellStyles(target, { sourceWorkbook: source2 });
    expect(skipped.added).toEqual(['Only Source']);
    expect(skipped.skipped).toEqual(['Shared']);
    expect(styleOf(skipped.workbook, 0, 0)?.bg).toEqual({ rgb: '#999999' });

    const overwritten = mergeCellStyles(target, {
      sourceWorkbook: source2,
      onConflict: 'overwrite',
    });
    expect(overwritten.overwritten).toEqual(['Shared']);
    expect(styleOf(overwritten.workbook, 0, 0)?.bg).toEqual({ rgb: '#101010' });

    const renamed = mergeCellStyles(target, { sourceWorkbook: source2, onConflict: 'rename' });
    expect(renamed.renamed).toEqual([{ from: 'Shared', to: 'Shared 2' }]);
    expect(listCellStyles(renamed.workbook).map((s) => s.name)).toContain('Shared 2');
  });

  test('invalid names rejected; old snapshots get defaults', () => {
    expect(isValidCellStyleName('Good')).toBe(true);
    expect(isValidCellStyleName('')).toBe(false);
    expect(isValidCellStyleName('a/b')).toBe(false);
    expect(isValidCellStyleName('a:b')).toBe(false);
    expect(() => upsertCellStyle(seeded(), { name: 'bad/name', format: {} })).toThrow();
    const legacy = { ...seeded() } as Record<string, unknown>;
    delete legacy.cellStyles;
    delete legacy.deletedBuiltInCellStyles;
    delete legacy.cellStyleAssignments;
    const parsed = sheetWorkbookSchema.parse(legacy);
    expect(parsed.cellStyles).toEqual([]);
    expect(parsed.cellStyleAssignments).toEqual({});
  });
});
