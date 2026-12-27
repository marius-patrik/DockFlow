import { describe, expect, test } from 'bun:test';
import {
  lineSpacingFromTypstLeading,
  normalizeParagraphFormat,
  paragraphFormatStyle,
  typstLeading,
} from '../../src/lib/document/paragraph-format';
import { tiptapToTypst, typstToTiptap } from '../../src/server/tiptap-typst';

describe('paragraph format', () => {
  test('normalizes and clamps attrs', () => {
    const format = normalizeParagraphFormat({
      lineSpacingMode: 'multiple',
      lineSpacingMultiple: 99,
      spaceBeforePt: -4,
      indentLevel: 2.6,
      bogus: 1,
    });
    expect(format.lineSpacingMultiple).toBe(5);
    expect(format.spaceBeforePt).toBe(0);
    expect(format.indentLevel).toBe(3);
    expect(normalizeParagraphFormat(undefined).lineSpacingMode).toBeNull();
    expect(normalizeParagraphFormat({ lineSpacingMode: 'nope' }).lineSpacingMode).toBeNull();
  });

  test('renders editor CSS for each spacing mode', () => {
    const base = normalizeParagraphFormat({});
    expect(
      paragraphFormatStyle({ ...base, lineSpacingMode: 'multiple', lineSpacingMultiple: 1.5 }),
    ).toContain('line-height: 1.5');
    expect(
      paragraphFormatStyle({ ...base, lineSpacingMode: 'exact', lineSpacingPt: 18 }),
    ).toContain('line-height: 18pt');
    expect(
      paragraphFormatStyle({ ...base, lineSpacingMode: 'atLeast', lineSpacingPt: 18 }),
    ).toContain('max(1.65em, 18pt)');
    expect(
      paragraphFormatStyle({ ...base, spaceBeforePt: 12, spaceAfterPt: 6, indentLevel: 2 }),
    ).toBe('margin-top: 12pt; margin-bottom: 6pt; margin-left: 2.54cm');
  });

  test('typst leading round-trips', () => {
    const multiple = normalizeParagraphFormat({
      lineSpacingMode: 'multiple',
      lineSpacingMultiple: 1.15,
    });
    expect(typstLeading(multiple)).toBe('0.18em');
    expect(lineSpacingFromTypstLeading(0.18, 'em').lineSpacingMultiple).toBe(1.15);
    expect(lineSpacingFromTypstLeading(18, 'pt')).toEqual({
      lineSpacingMode: 'exact',
      lineSpacingMultiple: null,
      lineSpacingPt: 18,
    });
  });

  test('tiptap <-> typst preserves paragraph format and alignment', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: {
            textAlign: 'center',
            lineSpacingMode: 'multiple',
            lineSpacingMultiple: 1.5,
            spaceBeforePt: 12,
            spaceAfterPt: 6,
            indentLevel: 2,
          },
          content: [{ type: 'text', text: 'Hello world' }],
        },
        {
          type: 'heading',
          attrs: { level: 2, lineSpacingMode: 'exact', lineSpacingPt: 18 },
          content: [{ type: 'text', text: 'Title' }],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    const back = typstToTiptap(source).doc;
    const paragraph = back.content?.[0];
    expect(paragraph?.attrs).toMatchObject({
      textAlign: 'center',
      lineSpacingMode: 'multiple',
      lineSpacingMultiple: 1.5,
      spaceBeforePt: 12,
      spaceAfterPt: 6,
      indentLevel: 2,
    });
    expect(back.content?.[1].attrs).toMatchObject({
      level: 2,
      lineSpacingMode: 'exact',
      lineSpacingPt: 18,
    });
  });

  test('shading and borders normalize, render and round-trip', () => {
    const format = normalizeParagraphFormat({
      shadingColor: '#DDEBF7',
      borderPreset: 'bottom',
      borderColor: '#C00000',
      borderWidthPt: 99,
      borderStyle: 'dashed',
    });
    expect(format.shadingColor).toBe('#ddebf7');
    expect(format.borderWidthPt).toBe(6);
    expect(
      normalizeParagraphFormat({ shadingColor: 'red', borderPreset: 'nope' }).shadingColor,
    ).toBeNull();
    const style = paragraphFormatStyle(format);
    expect(style).toContain('background-color: #ddebf7');
    expect(style).toContain('border-bottom: 6pt dashed #c00000');
    for (const preset of ['bottom', 'all'] as const) {
      const doc = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: {
              shadingColor: '#ddebf7',
              borderPreset: preset,
              borderColor: '#c00000',
              borderWidthPt: 1.5,
              borderStyle: preset === 'all' ? 'double' : 'dashed',
              indentLevel: 1,
            },
            content: [{ type: 'text', text: 'Boxed' }],
          },
        ],
      };
      const { source, unsupported } = tiptapToTypst(doc);
      expect(unsupported).toEqual([]);
      expect(source).toContain('fill: rgb("#ddebf7")');
      const back = typstToTiptap(source).doc;
      expect(back.content?.[0].attrs).toMatchObject({
        shadingColor: '#ddebf7',
        borderPreset: preset,
        borderColor: '#c00000',
        borderWidthPt: 1.5,
        borderStyle: preset === 'all' ? 'double' : 'dashed',
        indentLevel: 1,
      });
    }
  });
});
