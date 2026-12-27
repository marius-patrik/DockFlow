import { describe, expect, test } from 'bun:test';
import {
  characterFormatStyle,
  growFontSize,
  normalizeCharacterFormat,
} from '../../src/lib/document/character-format';
import { tiptapToTypst, typstToTiptap } from '../../src/server/tiptap-typst';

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
      const marks = back.content?.[0].content?.[0].marks ?? [];
      const character = marks.filter((mark) => mark.type === 'characterFormat');
      expect(character.length).toBe(1);
      const merged = character[0].attrs ?? {};
      expect(merged.fontFamily).toBe('Liberation Serif');
      expect(merged.fontSizePt).toBe(14);
      expect(merged.underlineStyle).toBe(underlineStyle);
      expect(merged.underlineColor).toBe('#c00000');
      expect(marks.some((mark) => mark.type === 'underline')).toBe(true);
      expect(marks.some((mark) => mark.type === 'textColour')).toBe(true);
    }
  });
});
