import { describe, expect, test } from 'bun:test';
import {
  blankWorkbook,
  officeTheme,
  type SheetWorkbook,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { THEME_COLOR_SLOTS, THEME_GALLERY } from '@dockflow/plugin-sheet/functions/sheet-themes';
import { applyTheme } from '../../../packages/client/src/lib/apply-theme';
import { applyThemeTint } from '../../../packages/client/src/lib/apply-theme-tint';
import { deleteCustomTheme } from '../../../packages/client/src/lib/delete-custom-theme';
import { resolveThemeColor } from '../../../packages/client/src/lib/resolve-theme-color';
import { saveCustomTheme } from '../../../packages/client/src/lib/save-custom-theme';
import { setThemeColors } from '../../../packages/client/src/lib/set-theme-colors';
import { setThemeEffects } from '../../../packages/client/src/lib/set-theme-effects';
import { setThemeFonts } from '../../../packages/client/src/lib/set-theme-fonts';
import { themeColorSteps } from '../../../packages/client/src/lib/theme-color-steps';
import { themeFromXml } from '../../../packages/client/src/lib/theme-from-xml';
import { themeInfo } from '../../../packages/client/src/lib/theme-info';
import { themeToXml } from '../../../packages/client/src/lib/theme-to-xml';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Themes');
  const sheet = wb.sheets[wb.sheetOrder[0] as string];
  if (!sheet) throw new Error('no sheet');
  sheet.tabColor = '#4472c4'; // Office accent1
  sheet.cellData = {
    '0': {
      '0': {
        v: 'head',
        t: 1,
        s: { ff: 'Calibri Light', cl: { rgb: '#ffffff' }, bg: { rgb: '#4472c4' } },
      },
      '1': {
        v: 'body',
        t: 1,
        s: { ff: 'Calibri', cl: { rgb: '#ed7d31' }, bd: { b: { s: 1, cl: { rgb: '#70ad47' } } } },
      },
      '2': { v: 'plain', t: 1, s: { ff: 'Arial', cl: { rgb: '#123456' } } },
    },
  };
  sheet.conditionalFormats = [
    {
      range: { startRow: 0, startColumn: 0, endRow: 0, endColumn: 2 },
      type: 'cellIs',
      operator: 'greaterThan',
      formulae: ['0'],
      priority: 1,
      style: { bg: '#ffc000', color: '#000000' },
    },
  ];
  wb.styles = { shared: { ff: 'Calibri', bg: { rgb: '#5b9bd5' } } };
  wb.cellStyles = [
    {
      name: 'Mine',
      format: { fillColor: '#4472c4', fontFamily: 'Calibri Light' },
      patch: { fillColor: '#4472c4', fontFamily: 'Calibri Light' },
    },
  ];
  wb.tableStyles = [
    { name: 'T', headerFill: '#4472c4', headerColor: '#ffffff', bandFill: '#ddebf7' },
  ];
  return wb;
}

const sheetOf = (wb: SheetWorkbook) =>
  wb.sheets[wb.sheetOrder[0] as string] as NonNullable<SheetWorkbook['sheets'][string]>;
const styleOf = (wb: SheetWorkbook, col: string) =>
  sheetOf(wb).cellData['0']?.[col]?.s as Record<string, unknown>;

describe('sheet themes', () => {
  test('gallery is complete: 12 slots, fonts, effects on every theme', () => {
    const themeGalleryIds = THEME_GALLERY.map((entry) => entry.name);
    expect(new Set(themeGalleryIds).size).toBe(themeGalleryIds.length);
    expect([...themeGalleryIds].sort()).toEqual([
      'Banded',
      'Basis',
      'Berlin',
      'Circuit',
      'Damask',
      'Dividend',
      'Droplet',
      'Facet',
      'Frame',
      'Gallery',
      'Integral',
      'Ion',
      'Metropolitan',
      'Office',
      'Office 2007-2010',
      'Organic',
      'Parallax',
      'Quotable',
      'Retrospect',
      'Savon',
      'Slice',
      'Vapor Trail',
      'View',
      'Wisp',
    ]);
    expect(THEME_GALLERY[0]?.name).toBe('Office');
    for (const theme of THEME_GALLERY) {
      for (const slot of THEME_COLOR_SLOTS) expect(theme.colors[slot]).toMatch(/^#[0-9a-f]{6}$/);
      expect(theme.majorFont.length).toBeGreaterThan(0);
      expect(theme.minorFont.length).toBeGreaterThan(0);
    }
    expect(new Set(THEME_GALLERY.map((t) => t.name)).size).toBe(THEME_GALLERY.length);
  });

  test('defaults are Office; old saves without theme parse', () => {
    const info = themeInfo(workbook());
    expect(info.theme.name).toBe('Office');
    expect(info.summary).toContain('Calibri Light / Calibri');
    const legacy = JSON.parse(JSON.stringify(workbook())) as Record<string, unknown>;
    delete legacy.theme;
    delete legacy.customThemes;
    expect(sheetWorkbookSchema.parse(legacy).theme.name).toBe('Office');
  });

  test('tint math matches Excel direction and endpoints', () => {
    expect(applyThemeTint('#4472c4', 0)).toBe('#4472c4');
    expect(applyThemeTint('#4472c4', 1)).toBe('#ffffff');
    expect(applyThemeTint('#4472c4', -1)).toBe('#000000');
    expect(applyThemeTint('#000000', 0.5)).toBe('#808080');
    expect(resolveThemeColor(officeTheme(), 'accent1')).toBe('#4472c4');
    const steps = themeColorSteps(officeTheme());
    expect(steps).toHaveLength(12);
    expect(steps[4]?.steps).toHaveLength(5);
  });

  test('applying a gallery theme recolours and refonts consistently', () => {
    const facet = THEME_GALLERY.find((t) => t.name === 'Facet');
    if (!facet) throw new Error('no Facet');
    const { workbook: next, recoloured, refonted } = applyTheme(workbook(), { themeId: 'Facet' });
    expect(next.theme.name).toBe('Facet');
    expect(recoloured).toBeGreaterThanOrEqual(7);
    expect(refonted).toBeGreaterThanOrEqual(3);
    expect((styleOf(next, '0').bg as { rgb: string }).rgb).toBe(facet.colors.accent1);
    expect(styleOf(next, '0').ff).toBe(facet.majorFont);
    expect((styleOf(next, '1').cl as { rgb: string }).rgb).toBe(facet.colors.accent2);
    expect(styleOf(next, '1').ff).toBe(facet.minorFont);
    // Non-theme colour/font untouched.
    expect((styleOf(next, '2').cl as { rgb: string }).rgb).toBe('#123456');
    expect(styleOf(next, '2').ff).toBe('Arial');
    expect(sheetOf(next).tabColor).toBe(facet.colors.accent1);
    expect(sheetOf(next).conditionalFormats[0]?.style.bg).toBe(facet.colors.accent4);
    expect((next.styles.shared as { bg: { rgb: string } }).bg.rgb).toBe(facet.colors.accent5);
    expect(next.cellStyles[0]?.patch?.fillColor).toBe(facet.colors.accent1);
    expect(next.tableStyles[0]?.headerFill).toBe(facet.colors.accent1);
    // Original workbook unchanged (pure).
    expect(workbook().theme.name).toBe('Office');
  });

  test('tint-step colours remap at the same step', () => {
    const wb = workbook();
    const lightAccent = applyThemeTint('#4472c4', 0.8);
    const sheet = sheetOf(wb);
    sheet.cellData['1'] = { '0': { v: 'tint', t: 1, s: { bg: { rgb: lightAccent } } } };
    const { workbook: next } = applyTheme(wb, { themeId: 'Basis' });
    const basis = THEME_GALLERY.find((t) => t.name === 'Basis');
    const tintCell = sheetOf(next).cellData['1']?.['0'];
    if (!tintCell) throw new Error('no tint cell');
    const got = (tintCell.s as { bg: { rgb: string } }).bg.rgb;
    expect(got).toBe(applyThemeTint(basis ? basis.colors.accent1 : '', 0.8));
  });

  test('custom colours/fonts/effects mark the theme custom and recolour', () => {
    const coloured = setThemeColors(workbook(), { colors: { accent1: '#FF0000' } });
    expect(coloured.workbook.theme.name).toBe('Office (custom)');
    expect(coloured.workbook.theme.colors.accent1).toBe('#ff0000');
    expect(sheetOf(coloured.workbook).tabColor).toBe('#ff0000');
    expect(() => setThemeColors(workbook(), { colors: { accent1: 'red' } })).toThrow();
    const fonts = setThemeFonts(coloured.workbook, { majorFont: 'Georgia', minorFont: 'Verdana' });
    expect(styleOf(fonts.workbook, '0').ff).toBe('Georgia');
    expect(styleOf(fonts.workbook, '1').ff).toBe('Verdana');
    const effects = setThemeEffects(fonts.workbook, { effects: 'intense' });
    expect(effects.workbook.theme.effects).toBe('intense');
  });

  test('save/delete custom themes; built-in names refused', () => {
    const saved = saveCustomTheme(workbook(), { name: 'Mine' });
    expect(saved.workbook.customThemes.map((t) => t.name)).toEqual(['Mine']);
    expect(saved.workbook.theme.name).toBe('Mine');
    const applied = applyTheme(saved.workbook, { themeId: 'Mine' });
    expect(applied.workbook.theme.name).toBe('Mine');
    const deleted = deleteCustomTheme(saved.workbook, { name: 'Mine' });
    expect(deleted.workbook.customThemes).toHaveLength(0);
    expect(() => saveCustomTheme(workbook(), { name: 'Office' })).toThrow();
    expect(() => deleteCustomTheme(workbook(), { name: 'Nope' })).toThrow();
    expect(() => applyTheme(workbook(), { themeId: 'Nope' })).toThrow();
  });

  test('theme XML round-trips name, colours, fonts, effects', () => {
    for (const theme of [
      officeTheme(),
      THEME_GALLERY[5] as NonNullable<(typeof THEME_GALLERY)[number]>,
    ]) {
      const parsed = themeFromXml(themeToXml(theme));
      expect(parsed).toEqual(theme);
    }
    const xml = themeToXml(officeTheme());
    expect(xml).toContain('<a:sysClr val="windowText" lastClr="000000"/>');
    expect(xml).toContain('<a:sysClr val="window" lastClr="FFFFFF"/>');
  });

  test('theme XML parse is junk-tolerant', () => {
    const parsed = themeFromXml(
      '<a:theme name="Partial"><a:themeElements><a:clrScheme><a:accent1><a:srgbClr val="112233"/></a:accent1></a:clrScheme></a:themeElements></a:theme>',
    );
    expect(parsed.name).toBe('Partial');
    expect(parsed.colors.accent1).toBe('#112233');
    expect(parsed.colors.accent2).toBe(officeTheme().colors.accent2);
    expect(parsed.majorFont).toBe('Calibri Light');
    expect(themeFromXml('not xml at all').name).toBe('Office');
  });
});
