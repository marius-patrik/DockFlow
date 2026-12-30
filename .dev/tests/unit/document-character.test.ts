import { describe, expect, test } from 'bun:test';
import { characterFormatFromOpenTypeFeatures } from '../../../packages/client/src/lib/document/character-format-from-open-type-features';
import { characterFormatStyle } from '../../../packages/client/src/lib/document/character-format-style';
import { growFontSize } from '../../../packages/client/src/lib/document/grow-font-size';
import { normalizeCharacterFormat } from '../../../packages/client/src/lib/document/normalize-character-format';
import { openTypeFeatures } from '../../../packages/client/src/lib/document/open-type-features';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

describe('character format', () => {
  test('normalizes and clamps attrs', () => {
    const format = normalizeCharacterFormat({
      fontFamily: '  Liberation Serif ',
      fontSizePt: 99999,
      underlineStyle: 'wavy',
      underlineColor: '#C00000',
    });
    expect(format.fontFamily).toBe('Liberation Serif');
    expect(format.fontSizePt).toBe(1638);
    expect(format.underlineColor).toBe('#c00000');
    expect(normalizeCharacterFormat({ underlineStyle: 'nope' }).underlineStyle).toBeNull();
    expect(normalizeCharacterFormat({ underlineColor: '#c00000' }).underlineColor).toBeNull();
    expect(normalizeCharacterFormat(undefined).fontFamily).toBeNull();
  });

  test('renders editor CSS', () => {
    const style = characterFormatStyle(
      normalizeCharacterFormat({
        fontFamily: 'DejaVu Sans',
        fontSizePt: 14,
        underlineStyle: 'dotted',
        underlineColor: '#4472c4',
      }),
    );
    expect(style).toContain('font-family: "DejaVu Sans"');
    expect(style).toContain('font-size: 14pt');
    expect(style).toContain('text-decoration-style: dotted');
    expect(style).toContain('text-decoration-color: #4472c4');
    expect(characterFormatStyle(normalizeCharacterFormat({}))).toBe('');
  });

  test('grow/shrink steps through Word sizes', () => {
    expect(growFontSize(11, 1)).toBe(12);
    expect(growFontSize(11, -1)).toBe(10.5);
    expect(growFontSize(72, 1)).toBe(82);
    expect(growFontSize(8, -1)).toBe(7);
    expect(growFontSize(13, 1)).toBe(14);
  });

  test('tiptap <-> typst preserves font, size, underline style/colour', () => {
    for (const underlineStyle of ['single', 'double', 'dotted', 'dashed', 'wavy'] as const) {
      const doc = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Hello',
                marks: [
                  { type: 'underline' },
                  {
                    type: 'characterFormat',
                    attrs: {
                      fontFamily: 'Liberation Serif',
                      fontSizePt: 14,
                      underlineStyle,
                      underlineColor: '#c00000',
                    },
                  },
                  { type: 'textColour', attrs: { color: '#4472c4' } },
                ],
              },
            ],
          },
        ],
      };
      const { source, unsupported } = tiptapToTypst(doc);
      expect(unsupported).toEqual([]);
      const back = typstToTiptap(source).doc;
      const marks = back.content![0]!.content![0]!.marks ?? [];
      const character = marks.filter((mark) => mark.type === 'characterFormat');
      expect(character.length).toBe(1);
      const merged = character[0]!.attrs ?? {};
      expect(merged.fontFamily).toBe('Liberation Serif');
      expect(merged.fontSizePt).toBe(14);
      expect(merged.underlineStyle).toBe(underlineStyle);
      expect(merged.underlineColor).toBe('#c00000');
      expect(marks.some((mark) => mark.type === 'underline')).toBe(true);
      expect(marks.some((mark) => mark.type === 'textColour')).toBe(true);
    }
  });
  test('advanced attrs normalize, render CSS and round-trip through Typst', () => {
    const format = normalizeCharacterFormat({
      scalePercent: 9999,
      spacingPt: 1.5,
      positionPt: 3,
      kerningPt: 12,
      textEffect: 'glow',
      effectColor: '#FFC000',
      shadingColor: '#ddebf7',
      borderColor: '#4472c4',
    });
    expect(format.scalePercent).toBe(600);
    expect(format.effectColor).toBe('#ffc000');
    expect(normalizeCharacterFormat({ scalePercent: 100, spacingPt: 0 }).scalePercent).toBeNull();
    expect(normalizeCharacterFormat({ effectColor: '#ffc000' }).effectColor).toBeNull();
    const style = characterFormatStyle({ ...format, scalePercent: 150 });
    expect(style).toContain('letter-spacing: 1.5pt');
    expect(style).toContain('vertical-align: 3pt');
    expect(style).toContain('transform: scaleX(1.5)');
    expect(style).toContain('text-shadow: 0 0 4pt #ffc000');
    expect(style).toContain('background-color: #ddebf7');
    expect(style).toContain('border: 0.5pt solid #4472c4');

    for (const textEffect of ['outline', 'shadow', 'reflection', 'glow'] as const) {
      const doc = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Hello',
                marks: [
                  {
                    type: 'characterFormat',
                    attrs: {
                      fontSizePt: 14,
                      scalePercent: 150,
                      spacingPt: 1.5,
                      positionPt: -3,
                      kerningPt: 12,
                      textEffect,
                      effectColor: '#ffc000',
                      shadingColor: '#ddebf7',
                      borderColor: '#4472c4',
                    },
                  },
                ],
              },
            ],
          },
        ],
      };
      const { source, unsupported } = tiptapToTypst(doc);
      expect(unsupported).toEqual([]);
      expect(source).toContain('tracking: 1.5pt');
      expect(source).toContain('#scale(x: 150%');
      expect(source).toContain('#move(dy: 3pt)');
      const back = typstToTiptap(source).doc;
      const character = (back.content![0]!.content![0]!.marks ?? []).filter(
        (mark) => mark.type === 'characterFormat',
      );
      expect(character.length).toBe(1);
      const merged = normalizeCharacterFormat(character[0]!.attrs);
      expect(merged.fontSizePt).toBe(14);
      expect(merged.scalePercent).toBe(150);
      expect(merged.spacingPt).toBe(1.5);
      expect(merged.positionPt).toBe(-3);
      expect(merged.kerningPt).toBe(12);
      expect(merged.textEffect).toBe(textEffect);
      expect(merged.effectColor).toBe('#ffc000');
      expect(merged.shadingColor).toBe('#ddebf7');
      expect(merged.borderColor).toBe('#4472c4');
    }
  });
});

describe('character format OpenType', () => {
  test('features + language normalize, render CSS and round-trip', () => {
    const format = normalizeCharacterFormat({
      ligatures: 'standard-contextual',
      numberForm: 'oldstyle',
      numberSpacing: 'tabular',
      stylisticSet: 99,
      contextualAlternates: false,
      language: 'EN-gb',
    });
    expect(format.stylisticSet).toBe(20);
    expect(format.language).toBe('en-GB');
    expect(normalizeCharacterFormat({ ligatures: 'nope' }).ligatures).toBeNull();
    expect(normalizeCharacterFormat({ language: 'not a tag!' }).language).toBeNull();
    expect(normalizeCharacterFormat({ language: 'sk' }).language).toBe('sk');
    expect(openTypeFeatures(format)).toContainEqual(['liga', 1]);
    expect(openTypeFeatures(format)).toContainEqual(['hlig', 0]);
    expect(openTypeFeatures(format)).toContainEqual(['ss20', 1]);
    expect(openTypeFeatures(format)).toContainEqual(['calt', 0]);
    const style = characterFormatStyle(format);
    expect(style).toContain('font-feature-settings: "liga" 1, "clig" 1, "hlig" 0, "dlig" 0');
    expect(style).toContain('"onum" 1');
    expect(style).toContain('"tnum" 1');
    // Inverse mapping for every ligature mode the serializer emits.
    for (const ligatures of [
      'none',
      'standard',
      'contextual',
      'historical',
      'discretionary',
      'standard-contextual',
      'standard-historical',
      'contextual-historical',
      'standard-contextual-historical',
      'all',
    ] as const) {
      const features = Object.fromEntries(
        openTypeFeatures(normalizeCharacterFormat({ ligatures })),
      );
      expect(characterFormatFromOpenTypeFeatures(features).ligatures).toBe(ligatures);
    }

    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { textDirection: 'rtl' },
          content: [
            {
              type: 'text',
              text: 'Hello 123',
              marks: [
                {
                  type: 'characterFormat',
                  attrs: {
                    ligatures: 'none',
                    numberForm: 'lining',
                    numberSpacing: 'proportional',
                    stylisticSet: 3,
                    contextualAlternates: false,
                    language: 'en-GB',
                  },
                },
              ],
            },
          ],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('features: ("liga": 0');
    expect(source).toContain('"ss03": 1');
    expect(source).toContain('lang: "en"');
    expect(source).toContain('region: "GB"');
    expect(source).toContain('#text(dir: rtl)');
    const back = typstToTiptap(source).doc;
    expect(back.content![0]!.attrs?.textDirection).toBe('rtl');
    const character = (back.content![0]!.content![0]!.marks ?? []).filter(
      (mark) => mark.type === 'characterFormat',
    );
    expect(character.length).toBe(1);
    const merged = normalizeCharacterFormat(character[0]!.attrs);
    expect(merged.ligatures).toBe('none');
    expect(merged.numberForm).toBe('lining');
    expect(merged.numberSpacing).toBe('proportional');
    expect(merged.stylisticSet).toBe(3);
    expect(merged.contextualAlternates).toBe(false);
    expect(merged.language).toBe('en-GB');
  });
});

describe('character format enclose / phonetic / fit text', () => {
  test('normalizes, clamps and renders CSS', () => {
    const format = normalizeCharacterFormat({
      enclose: 'diamond',
      encloseStyle: 'enlarge',
      rubyText: '  かんじ[注] ',
      rubyAlign: 'distributed',
      fitTextWidthCm: 999,
    });
    expect(format.enclose).toBe('diamond');
    expect(format.rubyText).toBe('かんじ注');
    expect(format.fitTextWidthCm).toBe(50);
    expect(normalizeCharacterFormat({ enclose: 'star' }).enclose).toBeNull();
    expect(normalizeCharacterFormat({ encloseStyle: 'shrink' }).encloseStyle).toBeNull();
    expect(normalizeCharacterFormat({ rubyAlign: 'left' }).rubyAlign).toBeNull();
    expect(normalizeCharacterFormat({ rubyText: '   ' }).rubyText).toBeNull();
    const style = characterFormatStyle(format);
    expect(style).toContain('background-image: url("data:image/svg+xml,');
    expect(style).toContain('position: relative');
    expect(style).toContain('width: 50cm');
    expect(style).toContain('text-justify: inter-character');
    expect(
      characterFormatStyle(normalizeCharacterFormat({ enclose: 'circle', encloseStyle: 'shrink' })),
    ).toContain('border-radius: 50%');
  });

  test('round-trips every shape and ruby alignment through Typst', () => {
    for (const enclose of ['circle', 'box', 'triangle', 'diamond'] as const) {
      for (const rubyAlign of ['left', 'center', 'right', 'distributed'] as const) {
        const doc = {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: '漢字 test',
                  marks: [
                    {
                      type: 'characterFormat',
                      attrs: {
                        enclose,
                        encloseStyle: 'enlarge',
                        rubyText: 'かんじ',
                        rubyAlign,
                        fitTextWidthCm: 3.5,
                      },
                    },
                  ],
                },
              ],
            },
          ],
        };
        const { source, unsupported } = tiptapToTypst(doc);
        expect(unsupported).toEqual([]);
        expect(source).toContain(`/* enclose: ${enclose} enlarge */`);
        expect(source).toContain(`/* ruby: ${rubyAlign} `);
        expect(source).toContain('#box(width: 3.5cm)');
        const back = typstToTiptap(source).doc;
        const character = (back.content![0]!.content![0]!.marks ?? []).filter(
          (mark) => mark.type === 'characterFormat',
        );
        expect(character.length).toBe(1);
        const merged = normalizeCharacterFormat(character[0]!.attrs);
        expect(merged.enclose).toBe(enclose);
        expect(merged.encloseStyle).toBe('enlarge');
        expect(merged.rubyText).toBe('かんじ');
        expect(merged.rubyAlign).toBe(rubyAlign);
        expect(merged.fitTextWidthCm).toBe(3.5);
        expect(back.content![0]!.content![0]!.text).toBe('漢字 test');
      }
    }
  });
});

describe('character format East Asian layout', () => {
  test('normalizes, renders CSS and round-trips through Typst', () => {
    for (const eastAsianLayout of ['horizontal-in-vertical', 'combine-characters'] as const) {
      const format = normalizeCharacterFormat({ eastAsianLayout });
      expect(format.eastAsianLayout).toBe(eastAsianLayout);
      const style = characterFormatStyle(format);
      if (eastAsianLayout === 'horizontal-in-vertical') {
        expect(style).toContain('text-combine-upright: all');
        expect(style).toContain('writing-mode: vertical-rl');
      } else {
        expect(style).toContain('word-break: break-all');
        expect(style).toContain('max-width: 2.2ch');
      }
      const doc = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: '2026年',
                marks: [{ type: 'characterFormat', attrs: { eastAsianLayout } }],
              },
            ],
          },
        ],
      };
      const { source, unsupported } = tiptapToTypst(doc);
      expect(unsupported).toEqual([]);
      expect(source).toContain(`/* east-asian: ${eastAsianLayout} */`);
      const back = typstToTiptap(source).doc;
      const mark = (back.content![0]!.content![0]!.marks ?? []).find(
        (entry) => entry.type === 'characterFormat',
      );
      expect(normalizeCharacterFormat(mark?.attrs).eastAsianLayout).toBe(eastAsianLayout);
      expect(back.content![0]!.content![0]!.text).toBe('2026年');
    }
    expect(normalizeCharacterFormat({ eastAsianLayout: 'sideways' }).eastAsianLayout).toBeNull();
  });
});
