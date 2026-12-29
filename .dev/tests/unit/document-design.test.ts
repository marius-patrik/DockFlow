import { describe, expect, test } from 'bun:test';
import {
  applyColourSet,
  applyFontPair,
  applySpacingSet,
  COLOUR_SETS,
  DEFAULT_DOCUMENT_DESIGN,
  DOCUMENT_THEMES,
  designCssVariables,
  designFromTheme,
  designStyleOverrides,
  designTypst,
  EFFECTS_SETS,
  FONT_PAIRS,
  normalizeDocumentDesign,
  normalizeSavedThemes,
  pageBackgroundCss,
  pageBorderCss,
  parseThmxXml,
  SPACING_SETS,
  STYLE_SETS,
  saveThemeToLibrary,
  themeToThmxXml,
  WATERMARK_GALLERY,
} from '../../../packages/client/src/lib/document/design';

describe('document design catalogues', () => {
  test('themes, colour sets, font pairs, effects, style and spacing sets', () => {
    const documentThemesIds = DOCUMENT_THEMES.map((entry) => entry.id);
    expect(new Set(documentThemesIds).size).toBe(documentThemesIds.length);
    expect([...documentThemesIds].sort()).toEqual([
      'facet',
      'integral',
      'ion',
      'office',
      'organic',
      'retrospect',
      'slice',
      'vapor-trail',
    ]);
    expect(new Set(DOCUMENT_THEMES.map((theme) => theme.id)).size).toBe(DOCUMENT_THEMES.length);
    const colourSetsIds = COLOUR_SETS.map((entry) => entry.id);
    expect(new Set(colourSetsIds).size).toBe(colourSetsIds.length);
    expect([...colourSetsIds].sort()).toEqual([
      'blue-warm',
      'facet',
      'greyscale',
      'integral',
      'ion',
      'office',
      'organic',
      'retrospect',
      'slice',
      'vapor-trail',
    ]);
    const fontPairsIds = FONT_PAIRS.map((entry) => entry.id);
    expect(new Set(fontPairsIds).size).toBe(fontPairsIds.length);
    expect([...fontPairsIds].sort()).toEqual([
      'editorial',
      'mono',
      'office',
      'sans',
      'serif',
      'technical',
    ]);
    expect(EFFECTS_SETS.map((set) => set.id)).toEqual(['none', 'subtle', 'moderate', 'intense']);
    const styleSetsIds = STYLE_SETS.map((entry) => entry.id);
    expect(new Set(styleSetsIds).size).toBe(styleSetsIds.length);
    expect([...styleSetsIds].sort()).toEqual([
      'default',
      'distinctive',
      'elegant',
      'fancy',
      'manuscript',
      'newsprint',
      'simple',
      'word-2003',
      'word-2010',
      'word-2013',
    ]);
    expect(SPACING_SETS.map((set) => set.id)).toContain('compact');
    expect(SPACING_SETS.map((set) => set.id)).toContain('relaxed');
    expect(WATERMARK_GALLERY.map((entry) => entry.text)).toContain('CONFIDENTIAL');
    expect(WATERMARK_GALLERY.map((entry) => entry.text)).toContain('DRAFT');
  });
});

describe('normalizeDocumentDesign', () => {
  test('absent input is the stock design', () => {
    expect(normalizeDocumentDesign(null)).toEqual(DEFAULT_DOCUMENT_DESIGN);
    expect(normalizeDocumentDesign('junk')).toEqual(DEFAULT_DOCUMENT_DESIGN);
  });

  test('junk is repaired and numbers clamped', () => {
    const design = normalizeDocumentDesign({
      themeId: 42,
      colours: { accent1: 'red', text: '#AABBCC' },
      effects: 'wild',
      styleSet: 'nope',
      defaults: { fontSizePt: 500, lineSpacing: 0 },
      watermark: { kind: 'text', opacity: 9, picture: 'https://example.com/x.png' },
      pageBackground: { kind: 'gradient', angle: 999 },
      pageBorder: { style: 'art', art: 'skulls', widthPt: 99 },
      printBackground: false,
    });
    expect(design.themeId).toBe('office');
    expect(design.colours.accent1).toBe(DEFAULT_DOCUMENT_DESIGN.colours.accent1);
    expect(design.colours.text).toBe('#aabbcc');
    expect(design.effects).toBe('subtle');
    expect(design.styleSet).toBe('default');
    expect(design.defaults.fontSizePt).toBe(36);
    expect(design.defaults.lineSpacing).toBe(0.5);
    expect(design.watermark.opacity).toBe(1);
    expect(design.watermark.picture).toBe('');
    expect(design.pageBackground.angle).toBe(360);
    expect(design.pageBorder.art).toBe('stars');
    expect(design.pageBorder.widthPt).toBe(12);
    expect(design.printBackground).toBe(false);
  });

  test('picture data URLs survive within the cap', () => {
    const picture = 'data:image/png;base64,iVBORw0KGgo=';
    const design = normalizeDocumentDesign({
      watermark: { kind: 'picture', picture },
      pageBackground: { kind: 'picture', picture },
    });
    expect(design.watermark.picture).toBe(picture);
    expect(design.pageBackground.picture).toBe(picture);
  });
});

describe('apply operations', () => {
  test('theme, colour set, font pair and spacing set', () => {
    const facet = DOCUMENT_THEMES.find((theme) => theme.id === 'facet');
    if (!facet) throw new Error('facet theme missing');
    const themed = designFromTheme(facet, DEFAULT_DOCUMENT_DESIGN);
    expect(themed.themeId).toBe('facet');
    expect(themed.colours.accent1).toBe('#00b0b9');
    expect(themed.defaults.fontFamily).toBe(facet.fonts.body);

    const recoloured = applyColourSet(themed, COLOUR_SETS[COLOUR_SETS.length - 1]!);
    expect(recoloured.themeId).toBe('custom');
    expect(recoloured.fonts).toEqual(themed.fonts);

    const refonted = applyFontPair(recoloured, FONT_PAIRS[3]!);
    expect(refonted.fonts.heading).toBe(FONT_PAIRS[3]!.heading);
    expect(refonted.defaults.fontFamily).toBe(FONT_PAIRS[3]!.body);

    const compact = SPACING_SETS.find((set) => set.id === 'compact');
    if (!compact) throw new Error('compact spacing missing');
    const respaced = applySpacingSet(refonted, compact);
    expect(respaced.spacing).toBe('compact');
    expect(respaced.defaults.spaceAfterPt).toBe(2);
    expect(respaced.defaults.lineSpacing).toBe(1);
  });

  test('style overrides carry colours, fonts, spacing and style set', () => {
    const design = normalizeDocumentDesign({
      ...DEFAULT_DOCUMENT_DESIGN,
      styleSet: 'distinctive',
      colours: { ...DEFAULT_DOCUMENT_DESIGN.colours, accent1: '#123456' },
    });
    const overrides = designStyleOverrides(design);
    const normal = overrides.find((style) => style.id === 'normal');
    const heading1 = overrides.find((style) => style.id === 'heading-1');
    const title = overrides.find((style) => style.id === 'title');
    expect(normal?.character.format?.fontSizePt).toBe(11);
    expect(normal?.paragraph.spaceAfterPt).toBe(8);
    expect(heading1?.character.color).toBe('#123456');
    expect(heading1?.character.bold).toBe(true);
    expect(heading1?.character.allCaps).toBe(true);
    expect(heading1?.character.format?.fontFamily).toBe(design.fonts.heading);
    expect(title?.textAlign).toBe('left');
  });

  test('css variables expose theme to galleries', () => {
    const vars = designCssVariables(DEFAULT_DOCUMENT_DESIGN);
    expect(vars['--doc-accent']).toBe('#2e74b5');
    expect(vars['--doc-hyperlink']).toBe('#0563c1');
    expect(vars['--doc-heading-shadow']).toContain('rgb(0 0 0');
  });
});

describe('page background and borders', () => {
  test('background css per kind', () => {
    const base = DEFAULT_DOCUMENT_DESIGN.pageBackground;
    expect(pageBackgroundCss(base)).toBe('');
    expect(pageBackgroundCss({ ...base, kind: 'fill', colour: '#ffeecc' })).toBe('#ffeecc');
    expect(pageBackgroundCss({ ...base, kind: 'gradient', angle: 90 })).toContain(
      'linear-gradient(90deg',
    );
    expect(pageBackgroundCss({ ...base, kind: 'pattern', pattern: 'grid' })).toContain(
      'linear-gradient',
    );
    expect(pageBackgroundCss({ ...base, kind: 'texture', pattern: 'parchment' })).toContain(
      '#f7ecd2',
    );
    expect(
      pageBackgroundCss({ ...base, kind: 'picture', picture: 'data:image/png;base64,AA==' }),
    ).toContain('url("data:image/png');
  });

  test('border css and art', () => {
    const base = DEFAULT_DOCUMENT_DESIGN.pageBorder;
    expect(pageBorderCss(base)).toBeNull();
    expect(pageBorderCss({ ...base, style: 'double', widthPt: 2 })?.border).toBe(
      '2pt double #2e74b5',
    );
    expect(pageBorderCss({ ...base, style: 'art', art: 'hearts' })?.border).toContain('dotted');
  });
});

describe('.thmx theme files', () => {
  test('xml round-trips colours, fonts, name and effects', () => {
    const design = designFromTheme(DOCUMENT_THEMES[7]!, DEFAULT_DOCUMENT_DESIGN);
    const xml = themeToThmxXml(design);
    expect(xml).toContain('<a:clrScheme');
    const parsed = parseThmxXml(xml);
    expect(parsed?.themeName).toBe('Vapor Trail');
    expect(parsed?.colours).toEqual(design.colours);
    expect(parsed?.fonts).toEqual(design.fonts);
    expect(parsed?.effects).toBe('intense');
  });

  test('foreign theme xml with sysClr parses; junk refused', () => {
    const foreign = `<?xml version="1.0"?><a:theme xmlns:a="urn:x" name="Contoso"><a:themeElements><a:clrScheme name="Contoso"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:accent1><a:srgbClr val="4472C4"/></a:accent1></a:clrScheme><a:fontScheme name="x"><a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`;
    const parsed = parseThmxXml(foreign);
    expect(parsed?.themeName).toBe('Contoso');
    expect(parsed?.colours.accent1).toBe('#4472c4');
    expect(parsed?.fonts).toEqual({ heading: 'Calibri Light', body: 'Calibri' });
    expect(parseThmxXml('<html>nope</html>')).toBeNull();
  });

  test('saved theme library normalises and dedupes by name', () => {
    const library = saveThemeToLibrary([], 'My Theme', DEFAULT_DOCUMENT_DESIGN);
    const again = saveThemeToLibrary(library, 'My Theme', {
      ...DEFAULT_DOCUMENT_DESIGN,
      effects: 'intense',
    });
    expect(again).toHaveLength(1);
    expect(again[0]!.design.effects).toBe('intense');
    expect(normalizeSavedThemes([{ name: '' }, 'junk', ...again])).toHaveLength(1);
    expect(normalizeSavedThemes('junk')).toEqual([]);
  });
});

describe('designTypst', () => {
  test('theme colours, fonts and spacing emit; background gated by print option', () => {
    const design = normalizeDocumentDesign({
      ...DEFAULT_DOCUMENT_DESIGN,
      watermark: { ...DEFAULT_DOCUMENT_DESIGN.watermark, kind: 'text', text: 'DRAFT' },
      pageBackground: {
        ...DEFAULT_DOCUMENT_DESIGN.pageBackground,
        kind: 'fill',
        colour: '#ffeecc',
      },
      pageBorder: { ...DEFAULT_DOCUMENT_DESIGN.pageBorder, style: 'solid' },
    });
    const lines = designTypst(design, (text) => text).join('\n');
    expect(lines).toContain('#show heading: set text(font: "DejaVu Sans", fill: rgb("#2e74b5"))');
    expect(lines).toContain('#set page(background:');
    expect(lines).toContain('DRAFT');
    expect(lines).toContain('rotate(-45deg)');

    const screenOnly = designTypst({ ...design, printBackground: false }, (text) => text).join(
      '\n',
    );
    expect(screenOnly.split('\n').filter((l) => l.includes('page(background'))).toEqual([]);
    expect(screenOnly).toContain('#show heading');
  });

  test('first-page border gates on the page counter', () => {
    const design = normalizeDocumentDesign({
      ...DEFAULT_DOCUMENT_DESIGN,
      pageBorder: { ...DEFAULT_DOCUMENT_DESIGN.pageBorder, style: 'double', applyTo: 'first' },
    });
    const lines = designTypst(design, (text) => text).join('\n');
    expect(lines).toContain('counter(page).get().first() == 1');
  });
});
