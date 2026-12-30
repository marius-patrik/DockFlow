import { describe, expect, test } from 'bun:test';
import { DEFAULT_AUTOCORRECT_OPTIONS } from '@dockflow/plugin-document/functions/autocorrect';
import {
  assignSymbolAutoCorrect,
  EMOJI_CATEGORIES,
  EQUATION_GALLERY,
  equationPreview,
  equationTypst,
  normalizeEquation,
  normalizeRecentSymbols,
  pushRecentSymbol,
  recognizeInkEquation,
  SPECIAL_CHARACTERS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
  searchEmoji,
  searchSymbols,
  symbolCatalogue,
} from '@dockflow/plugin-document/functions/symbols';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

describe('symbol catalogue', () => {
  test('covers every subset with unique chars per subset', () => {
    const catalogue = symbolCatalogue();
    expect(catalogue.length).toBe(1533);
    expect(
      SYMBOL_SUBSETS.map((subset) => [
        subset.id,
        catalogue.filter((entry) => entry.subset === subset.id).length,
      ]),
    ).toEqual([
      ['latin1', 94],
      ['latin-ext-a', 128],
      ['greek', 56],
      ['cyrillic', 66],
      ['punctuation', 33],
      ['currency', 35],
      ['letterlike', 56],
      ['arrows', 112],
      ['math', 256],
      ['technical', 153],
      ['geometric', 96],
      ['misc', 256],
      ['dingbats', 192],
    ]);
    for (const subset of SYMBOL_SUBSETS) {
      const entries = catalogue.filter((entry) => entry.subset === subset.id);
      expect(new Set(entries.map((entry) => entry.char)).size).toBe(entries.length);
    }
  });

  test('search by name, character and codepoint', () => {
    expect(searchSymbols('copyright').map((entry) => entry.char)).toContain('©');
    expect(searchSymbols('©').map((entry) => entry.code)).toContain('U+00A9');
    expect(searchSymbols('U+03C0').map((entry) => entry.char)).toEqual(['π']);
    expect(searchSymbols('00a9').map((entry) => entry.char)).toEqual(['©']);
    expect(searchSymbols('arrow').map((entry) => entry.subset)).toEqual(
      Array.from({ length: 112 }, () => 'arrows'),
    );
  });

  test('font and subset filters narrow the catalogue', () => {
    const symbolFont = searchSymbols('', { font: 'symbol' });
    expect(symbolFont.every((entry) => entry.subset !== 'latin1')).toBe(true);
    expect(symbolFont.some((entry) => entry.char === 'π')).toBe(true);
    const greek = searchSymbols('', { subset: 'greek' });
    expect(greek.every((entry) => entry.subset === 'greek')).toBe(true);
    expect(SYMBOL_FONTS.map((font) => font.id)).toContain('wingdings');
  });
});

describe('special characters and emoji', () => {
  test('special characters carry shortcuts and AutoCorrect sequences', () => {
    const byChar = new Map(SPECIAL_CHARACTERS.map((entry) => [entry.char, entry]));
    expect(byChar.get('©')?.autoCorrect).toBe('(c)');
    expect(byChar.get('™')?.shortcut).toBe('Alt+Ctrl+T');
    expect(byChar.get('—')?.name).toBe('Em dash');
    expect(byChar.get('…')).toBeDefined();
    expect(byChar.get('§')).toBeDefined();
    expect(byChar.get('¶')).toBeDefined();
  });

  test('emoji categories search by name', () => {
    const emojiCategoriesIds = EMOJI_CATEGORIES.map((entry) => entry.id);
    expect(new Set(emojiCategoriesIds).size).toBe(emojiCategoriesIds.length);
    expect([...emojiCategoriesIds].sort()).toEqual([
      'animals',
      'food',
      'objects',
      'people',
      'smileys',
      'symbols',
      'travel',
    ]);
    expect(searchEmoji('rocket').map((entry) => entry.char)).toContain('🚀');
    expect(searchEmoji('heart').map((entry) => entry.char)).toEqual([
      '😍',
      '❤️',
      '🧡',
      '💛',
      '💚',
      '💙',
      '💜',
      '🖤',
    ]);
    expect(searchEmoji('').length).toBe(181);
  });
});

describe('recent symbols and AutoCorrect assignment', () => {
  test('recent list dedupes, caps and repairs junk', () => {
    expect(pushRecentSymbol(['©', '™'], '™')).toEqual(['™', '©']);
    expect(normalizeRecentSymbols(['©', '©', 3, '', '™'])).toEqual(['©', '™']);
    expect(normalizeRecentSymbols('junk')).toEqual([]);
    const many = Array.from({ length: 40 }, (_, i) => String.fromCodePoint(0x2600 + i));
    expect(normalizeRecentSymbols(many)).toHaveLength(24);
  });

  test('assignment merges into replacements and validates', () => {
    const result = assignSymbolAutoCorrect(DEFAULT_AUTOCORRECT_OPTIONS, '(star)', '★');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.options.replacements['(star)']).toBe('★');
    expect(assignSymbolAutoCorrect(DEFAULT_AUTOCORRECT_OPTIONS, 'two words', '★').ok).toBe(false);
    expect(assignSymbolAutoCorrect(DEFAULT_AUTOCORRECT_OPTIONS, '', '★').ok).toBe(false);
    expect(assignSymbolAutoCorrect(DEFAULT_AUTOCORRECT_OPTIONS, '(x)', '').ok).toBe(false);
  });
});

describe('equations', () => {
  test('gallery presets preview and convert', () => {
    const equationGalleryIds = EQUATION_GALLERY.map((entry) => entry.id);
    expect(new Set(equationGalleryIds).size).toBe(equationGalleryIds.length);
    expect([...equationGalleryIds].sort()).toEqual([
      'area-circle',
      'binomial',
      'derivative',
      'euler',
      'fraction',
      'integral',
      'limit',
      'product',
      'pythagoras',
      'quadratic',
      'sqrt',
      'sum',
    ]);
    for (const preset of EQUATION_GALLERY) {
      expect(equationPreview(preset.source).length).toBeGreaterThan(0);
      expect(equationTypst(preset.source).match(/\\/g) ?? []).toEqual([]);
    }
  });

  test('preview renders fractions, roots, greek and scripts', () => {
    expect(equationPreview('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}')).toBe(
      'x = (-b ± √(b² - 4ac))/(2a)',
    );
    expect(equationPreview('\\alpha + \\beta \\leq \\pi')).toBe('α + β ≤ π');
    expect(equationPreview('a_{n+1}')).toBe('aₙ₊₁');
  });

  test('typst conversion keeps script attachment', () => {
    expect(equationTypst('\\sum_{i=1}^{n} i')).toBe('sum_(i=1)^n i');
    expect(equationTypst('\\frac{a}{b}')).toBe('frac(a, b)');
    expect(equationTypst('\\sqrt[3]{x}')).toBe('root(3, x)');
    expect(equationTypst('e^{i\\pi} + 1 = 0')).toBe('e^(i pi) + 1 = 0');
  });

  test('normalizeEquation repairs junk and caps source', () => {
    expect(normalizeEquation(null)).toEqual({ source: '', display: false });
    expect(normalizeEquation({ source: 'x'.repeat(900), display: 'yes' })).toEqual({
      source: 'x'.repeat(500),
      display: false,
    });
  });

  test('equation node round-trips through Typst', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Energy ' },
            {
              type: 'equation',
              attrs: { source: 'E = mc^2', display: false },
            },
            { type: 'text', text: ' and ' },
            {
              type: 'equation',
              attrs: { source: '\\frac{a}{b}', display: true },
            },
          ],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc as never);
    expect(unsupported).toEqual([]);
    expect(source).toContain('$E = m c^2$');
    expect(source).toContain('$ frac(a, b) $');
    const back = typstToTiptap(source).doc;
    const text = JSON.stringify(back);
    expect(text).toContain('"type":"equation"');
    expect(text).toContain('E = mc^2');
    expect(text).toContain('display":true');
  });

  test('plain Typst math parses to an equation', () => {
    const back = typstToTiptap('Value $x^2$ here.').doc;
    expect(JSON.stringify(back)).toContain('"type":"equation"');
  });
});

describe('ink equation recognition', () => {
  test('recognises multi-stroke plus and equals', () => {
    const plus = recognizeInkEquation([
      [
        { x: 50, y: 0 },
        { x: 50, y: 100 },
      ],
      [
        { x: 0, y: 50 },
        { x: 100, y: 50 },
      ],
    ]);
    expect(plus[0]?.symbol).toBe('+');
    expect(plus[0]?.score).toBeGreaterThan(0.9);
    const equals = recognizeInkEquation([
      [
        { x: 0, y: 30 },
        { x: 100, y: 30 },
      ],
      [
        { x: 0, y: 70 },
        { x: 100, y: 70 },
      ],
    ]);
    expect(equals[0]?.symbol).toBe('=');
  });

  test('recognises a hand-drawn square root and digit', () => {
    const root = recognizeInkEquation([
      [
        { x: 0, y: 55 },
        { x: 25, y: 55 },
        { x: 45, y: 100 },
        { x: 70, y: 0 },
        { x: 100, y: 0 },
      ],
    ]);
    expect(root[0]?.symbol).toBe('√');
    const seven = recognizeInkEquation([
      [
        { x: 10, y: 5 },
        { x: 90, y: 5 },
        { x: 40, y: 100 },
      ],
    ]);
    expect(seven[0]?.symbol).toBe('7');
  });

  test('junk strokes return no candidates', () => {
    expect(recognizeInkEquation([])).toEqual([]);
    expect(recognizeInkEquation([[]])).toEqual([]);
  });
});
