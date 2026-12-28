import { describe, expect, test } from 'bun:test';
import {
  applyCellStyle,
  builtinCellStyles,
  cellStyleCatalogue,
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
    '0': { '0': { v: 'Head', t: 1 }, '1': { v: 5, t: 2 } },
    '1': { '0': { v: 'x', t: 1 }, '1': { v: 7, t: 2 } },
  };
  return workbook;
}

function styleOf(workbook: SheetWorkbook, row: number, column: number) {
  return workbook.sheets['sheet-1']?.cellData[String(row)]?.[String(column)]?.s as
    | Record<string, unknown>
    | undefined;
}

describe('sheet cell styles engine', () => {
  test('catalogue has the Excel built-ins', () => {
    const names = cellStyleCatalogue().styles.map((style) => style.name);
    for (const expected of [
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
      '20% - Accent6',
      'Comma',
      'Currency',
      'Percent',
    ]) {
      expect(names).toContain(expected);
    }
  });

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

  test('old snapshots parse with style defaults', () => {
    const parsed = sheetWorkbookSchema.parse({
      id: 'wb-1',
      name: 'Old',
      sheetOrder: ['sheet-1'],
      sheets: { 'sheet-1': { id: 'sheet-1', name: 'Sheet1' } },
    });
    expect(parsed.cellStyles).toEqual([]);
    expect(parsed.cellStyleAssignments).toEqual({});
    expect(parsed.deletedBuiltInCellStyles).toEqual([]);
  });

  test('apply materialises format and records assignment', () => {
    const { workbook, applied } = applyCellStyle(seeded(), {
      range: 'A1:B1',
      styleName: 'Good',
    });
    expect(applied).toBe(2);
    expect(styleOf(workbook, 0, 0)?.bg).toEqual({ rgb: '#c6efce' });
    expect(styleOf(workbook, 0, 1)?.cl).toEqual({ rgb: '#006100' });
    expect(workbook.cellStyleAssignments['sheet-1']).toEqual({ '0,0': 'Good', '0,1': 'Good' });
    expect(workbook.cellStyles.map((style) => style.name)).toContain('Good');
    // Per-cell border semantics: Total gives every cell a double bottom.
    const total = applyCellStyle(seeded(), { range: 'A1:B2', styleName: 'Total' }).workbook;
    const border = styleOf(total, 0, 0)?.bd as Record<string, { s: number }> | undefined;
    expect(border?.b?.s).toBe(7);
    // Empty cells in a finite range are styled too.
    const empty = applyCellStyle(blankWorkbook('Empty'), {
      range: 'B2:C3',
      styleName: 'Bad',
    });
    expect(empty.applied).toBe(4);
    expect(styleOf(empty.workbook, 2, 2)?.bg).toEqual({ rgb: '#ffc7ce' });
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
    // No assignment is Normal: applying it clears the assignment.
    expect(normal.workbook.cellStyleAssignments['sheet-1']?.['0,0']).toBeUndefined();
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: 'Nope' })).toThrow();
  });

  test('apply Normal clears assignment', () => {
    const styled = applyCellStyle(seeded(), { range: 'A1', styleName: 'Good' }).workbook;
    const cleared = applyCellStyle(styled, { range: 'A1', styleName: 'Normal' }).workbook;
    expect(cleared.cellStyleAssignments['sheet-1']).toBeUndefined();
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
    // Normal clears the assignment (xlsx import skips Normal linkage).
    expect(normal.workbook.cellStyleAssignments['sheet-1']?.['0,0']).toBeUndefined();
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: 'Nope' })).toThrow();
  });

  test('modify re-applies to assigned cells only', () => {
    const styled = applyCellStyle(seeded(), { range: 'A1', styleName: 'Good' }).workbook;
    const { workbook, reapplied } = upsertCellStyle(styled, {
      name: 'Good',
      format: { bold: true, fillColor: '#0000ff', fontColor: '#ffffff' },
    });
    expect(reapplied).toBe(1);
    expect(styleOf(workbook, 0, 0)?.bg).toEqual({ rgb: '#0000ff' });
    expect(styleOf(workbook, 0, 0)?.bl).toBe(1);
    expect(styleOf(workbook, 0, 1)).toBeUndefined();
  });

  test('modify re-applies to assigned cells only (slice 15)', () => {
  test('modify re-applies to assigned cells only (gallery view)', () => {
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

  test('duplicate uniquifies by name and rejects collisions', () => {
    const { workbook, style } = upsertCellStyle(seeded(), {
      name: 'My Good',
      sourceName: 'Good',
    });
    expect(style.format.fillColor).toBe('#c6efce');
    expect(style.builtIn).toBeUndefined();
    expect(() => upsertCellStyle(workbook, { name: 'my good', sourceName: 'Bad' })).toThrow(
      'already exists',
    );
    expect(() => upsertCellStyle(seeded(), { name: 'X', sourceName: 'Nope' })).toThrow('not found');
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

  test('delete keeps direct formatting, drops assignment, tombstones built-in', () => {
    const styled = applyCellStyle(seeded(), { range: 'A1:B1', styleName: 'Good' }).workbook;
    const { workbook, unassigned } = deleteCellStyle(styled, { name: 'Good' });
    expect(unassigned).toBe(2);
    expect(workbook.cellStyleAssignments).toEqual({});
    expect(styleOf(workbook, 0, 0)?.bg).toEqual({ rgb: '#c6efce' });
    expect(cellStyleCatalogue(workbook).styles.map((s) => s.name)).not.toContain('Good');
    expect(() => deleteCellStyle(workbook, { name: 'Normal' })).toThrow('cannot be deleted');
    expect(() => deleteCellStyle(workbook, { name: 'Good' })).toThrow('not found');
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

  test('new style from selection captures format and protection', () => {
    const formatted = applyCellFormat(seeded(), {
      range: 'A1',
      format: {
        fontFamily: 'Georgia',
        fontSize: 14,
        bold: true,
        italic: true,
        underline: 'double',
        fontColor: '#ff0000',
        fillColor: '#ffff00',
        border: { preset: 'all', style: 'medium', color: '#0000ff' },
        horizontal: 'center',
        vertical: 'middle',
        wrap: true,
        numberFormat: '0.00%',
      },
    }).workbook;
    const { workbook, style } = cellStyleFromSelection(formatted, {
      range: 'A1:B2',
      name: 'Captured',
      protection: { locked: false, hidden: true },
    });
    expect(style.format).toMatchObject({
      fontFamily: 'Georgia',
      fontSize: 14,
      bold: true,
      underline: 'double',
      fontColor: '#ff0000',
      fillColor: '#ffff00',
    });
    expect(style.format.border?.edges).toEqual({
      top: true,
      right: true,
      bottom: true,
      left: true,
    });
    expect(style.protection).toEqual({ locked: false, hidden: true });
    expect(workbook.cellStyles.map((s) => s.name)).toContain('Captured');
    // Round-trip: applying the captured style reproduces the look.
    const applied = applyCellStyle(workbook, { range: 'B2', styleName: 'Captured' }).workbook;
    expect(styleOf(applied, 1, 1)?.bg).toEqual({ rgb: '#ffff00' });
    expect(styleOf(applied, 1, 1)?.n).toEqual({ pattern: '0.00%' });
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
    expect(created.workbook.cellStyles.map((s) => s.name)).toContain('From A1');
    expect(() =>
      cellStyleFromSelection(created.workbook, { range: 'A1', name: 'From A1' }),
    ).toThrow();
  });

  test('merge styles with skip, overwrite and rename conflicts', () => {
    const source = upsertCellStyle(seeded(), {
      name: 'Brand',
      format: { bold: true, fillColor: '#123456' },
    }).workbook;
    const sourceStyled = applyCellStyle(source, { range: 'A1', styleName: 'Good' }).workbook;

    const added = mergeCellStyles(seeded(), { source: sourceStyled });
    expect(added.outcomes).toContainEqual({ name: 'Brand', action: 'added' });
    // Good conflicts with the built-in catalogue entry: default skip.
    expect(added.outcomes).toContainEqual({ name: 'Good', action: 'skipped' });

    const target = applyCellStyle(added.workbook, { range: 'A1', styleName: 'Brand' }).workbook;
    const changedSource = upsertCellStyle(source, {
      name: 'Brand',
      format: { italic: true, fillColor: '#654321' },
    }).workbook;
    const overwritten = mergeCellStyles(target, {
      source: changedSource,
      onConflict: 'overwrite',
    });
    expect(overwritten.outcomes).toContainEqual({ name: 'Brand', action: 'overwritten' });
    expect(styleOf(overwritten.workbook, 0, 0)?.bg).toEqual({ rgb: '#654321' });

    const renamed = mergeCellStyles(target, { source: changedSource, onConflict: 'rename' });
    expect(renamed.outcomes).toContainEqual({
      name: 'Brand',
      action: 'renamed',
      finalName: 'Brand 2',
    });
    expect(renamed.workbook.cellStyles.map((s) => s.name)).toContain('Brand 2');
  });

  test('invalid names and ranges are rejected', () => {
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: '  ' })).toThrow('Invalid');
    expect(() => applyCellStyle(seeded(), { range: 'nope', styleName: 'Good' })).toThrow(
      'Invalid range',
    );
    expect(() => upsertCellStyle(seeded(), { name: '' })).toThrow('Invalid');
    expect(() => cellStyleFromSelection(seeded(), { range: 'A1', name: 'Good' })).toThrow(
      'already exists',
  });
});

describe('sheet cell styles engine (slice 15)', () => {
  test('slice-15 catalogue completeness', () => {
    const names = builtinCellStyles().map((s) => s.name);
    for (const name of ['Heading 2', 'Heading 3', 'Accent6', 'Accent1 20%', 'Accent6 60%']) {
      expect(names).toContain(name);
    }
    expect(new Set(names).size).toBe(names.length);
    // The gallery list unions both catalogues, so it covers every built-in.
    const listed = listCellStyles(seeded()).map((s) => s.name);
    for (const name of names) expect(listed).toContain(name);
  test('apply Normal clears formatting and assignment', () => {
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
    expect(normal.workbook.cellStyleAssignments['sheet-1']?.['0,0']).toBeUndefined();
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: 'Nope' })).toThrow();
  test('modify reports created=false and re-applies', () => {
    const applied = applyCellStyle(seeded(), { range: 'A1', styleName: 'Good' }).workbook;
    const modified = upsertCellStyle(applied, {
      name: 'Good',
      format: { fontColor: '#111111', fillColor: '#222222', bold: true },
    expect(modified.created).toBe(false);
    expect(modified.reapplied).toBe(1);
    expect(styleOf(modified.workbook, 0, 0)?.bg).toEqual({ rgb: '#222222' });
    expect(styleOf(modified.workbook, 0, 0)?.bl).toBe(1);
    expect(styleOf(modified.workbook, 0, 1)).toBeUndefined();
    expect(listCellStyles(modified.workbook).find((s) => s.name === 'Good')?.format.fillColor).toBe(
      '#222222',
  test('create, duplicate uniquified, delete keeps direct formatting', () => {
    const created = upsertCellStyle(seeded(), {
      name: 'Mine',
      format: { fillColor: '#abcdef', bold: true },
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
  test('delete built-in tombstones it; upsert restores; Normal delete refused', () => {
    const deleted = deleteCellStyle(seeded(), { name: 'Bad' });
    expect(listCellStyles(deleted.workbook).map((s) => s.name)).not.toContain('Bad');
    const restored = upsertCellStyle(deleted.workbook, {
      name: 'Bad',
      format: { fillColor: '#ff0000' },
    expect(listCellStyles(restored.workbook).map((s) => s.name)).toContain('Bad');
    expect(() => deleteCellStyle(seeded(), { name: 'Normal' })).toThrow();
    expect(() => deleteCellStyle(seeded(), { name: 'Nope' })).toThrow();
  test('new style from selection captures format, protection and assignment', () => {
    const formatted = applyCellFormat(seeded(), {
      range: 'A1',
      format: {
        italic: true,
        fontColor: '#112233',
        fillColor: '#445566',
        border: { preset: 'all', style: 'medium', color: '#778899' },
      },
    }).workbook;
    const created = cellStyleFromSelection(formatted, {
      name: 'From A1',
      protection: { locked: false, hidden: true },
    expect(created.style.format).toMatchObject({
      italic: true,
      fontColor: '#112233',
      fillColor: '#445566',
    expect(created.style.format.border?.edges).toEqual({
      top: true,
      right: true,
      bottom: true,
      left: true,
    expect(created.style.format.border?.style).toBe('medium');
    expect(created.style.protection).toEqual({ locked: false, hidden: true });
    expect(created.workbook.cellStyleAssignments['sheet-1']?.['0,0']).toBe('From A1');
    expect(() =>
      cellStyleFromSelection(created.workbook, { range: 'A1', name: 'From A1' }),
    ).toThrow();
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
  test('invalid names and ranges are rejected', () => {
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: '  ' })).toThrow('Invalid');
    expect(() => applyCellStyle(seeded(), { range: 'nope', styleName: 'Good' })).toThrow(
      'Invalid range',
    );
    expect(() => upsertCellStyle(seeded(), { name: '' })).toThrow('Invalid');
    expect(() => cellStyleFromSelection(seeded(), { range: 'A1', name: 'Good' })).toThrow(
      'already exists',
    );
  });

  test('invalid names and ranges are rejected', () => {
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: '  ' })).toThrow('Invalid');
    expect(() => applyCellStyle(seeded(), { range: 'nope', styleName: 'Good' })).toThrow(
      'Invalid range',
    );
    expect(() => upsertCellStyle(seeded(), { name: '' })).toThrow('Invalid');
    expect(() => cellStyleFromSelection(seeded(), { range: 'A1', name: 'Good' })).toThrow(
      'already exists',
    );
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
    expect(parsed.deletedBuiltInCellStyles).toEqual([]);
    expect(parsed.cellStyleAssignments).toEqual({});
  });
});
