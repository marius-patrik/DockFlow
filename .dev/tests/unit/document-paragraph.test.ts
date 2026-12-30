import { describe, expect, test } from 'bun:test';
import { lineSpacingFromTypstLeading } from '../../../packages/client/src/lib/document/line-spacing-from-typst-leading';
import { normalizeParagraphFormat } from '../../../packages/client/src/lib/document/normalize-paragraph-format';
import { paragraphFormatStyle } from '../../../packages/client/src/lib/document/paragraph-format-style';
import { typstLeading } from '../../../packages/client/src/lib/document/typst-leading';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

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
    expect(back.content![1]!.attrs).toMatchObject({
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
      expect(back.content![0]!.attrs).toMatchObject({
        shadingColor: '#ddebf7',
        borderPreset: preset,
        borderColor: '#c00000',
        borderWidthPt: 1.5,
        borderStyle: preset === 'all' ? 'double' : 'dashed',
        indentLevel: 1,
      });
    }
  });

  test('paragraph-dialog fields normalize, render and round-trip', () => {
    const format = normalizeParagraphFormat({
      indentLeftCm: 99,
      indentRightCm: 2.54,
      firstLineIndentCm: -1.27,
      keepWithNext: 'true',
      widowControl: false,
      outlineLevel: 12,
      dontHyphenate: true,
    });
    expect(format.indentLeftCm).toBe(10);
    expect(format.keepWithNext).toBe(true);
    expect(format.widowControl).toBe(false);
    expect(format.outlineLevel).toBe(9);
    const style = paragraphFormatStyle(
      normalizeParagraphFormat({
        indentLevel: 1,
        indentLeftCm: 1.27,
        indentRightCm: 2.54,
        firstLineIndentCm: -1.27,
        keepWithNext: true,
        keepLines: true,
        widowControl: false,
        pageBreakBefore: true,
        dontHyphenate: true,
      }),
    );
    expect(style).toContain('margin-left: 2.54cm');
    expect(style).toContain('margin-right: 2.54cm');
    expect(style).toContain('text-indent: -1.27cm');
    expect(style).toContain('break-before: page');
    expect(style).toContain('break-after: avoid');
    expect(style).toContain('break-inside: avoid');
    expect(style).toContain('widows: 1; orphans: 1');
    expect(style).toContain('hyphens: none');

    const attrs = {
      indentLevel: 1,
      indentLeftCm: 1.27,
      indentRightCm: 2.54,
      firstLineIndentCm: -1.27,
      keepWithNext: true,
      keepLines: true,
      widowControl: false,
      pageBreakBefore: true,
      outlineLevel: 3,
      dontHyphenate: true,
      suppressLineNumbers: true,
    };
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs, content: [{ type: 'text', text: 'Kept' }] },
        {
          type: 'paragraph',
          attrs: { firstLineIndentCm: 1.27, pageBreakBefore: true },
          content: [{ type: 'text', text: 'Plain break' }],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('#pagebreak()');
    expect(source).toContain('sticky: true');
    expect(source).toContain('breakable: false');
    expect(source).toContain('first-line-indent: -1.27cm');
    expect(source).toContain('#text(hyphenate: false)');
    const back = typstToTiptap(source).doc;
    expect(back.content![0]!.attrs).toMatchObject(attrs);
    expect(back.content![1]!.attrs).toMatchObject({
      firstLineIndentCm: 1.27,
      pageBreakBefore: true,
    });
  });
});

describe('distributed alignment and Asian typography', () => {
  test('normalizes, renders CSS and round-trips through Typst', () => {
    const format = normalizeParagraphFormat({
      distributedAlign: true,
      lineBreakRules: 'strict',
      hangingPunctuation: true,
      allowLatinWrap: true,
    });
    expect(normalizeParagraphFormat({ lineBreakRules: 'loose' }).lineBreakRules).toBeNull();
    const style = paragraphFormatStyle(format);
    expect(style).toContain('text-align-last: justify');
    expect(style).toContain('text-justify: distribute');
    expect(style).toContain('line-break: strict');
    expect(style).toContain('hanging-punctuation: allow-end');
    expect(style).toContain('word-break: break-all');
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: {
            textAlign: 'justify',
            distributedAlign: true,
            lineBreakRules: 'strict',
            hangingPunctuation: true,
            allowLatinWrap: true,
          },
          content: [{ type: 'text', text: '均等割り付け distributed text' }],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('#par(justify: true)[/* distributed-align */');
    expect(source).toContain('line-break=strict');
    const back = typstToTiptap(source).doc;
    expect(back.content![0]!.attrs).toMatchObject({
      distributedAlign: true,
      lineBreakRules: 'strict',
      hangingPunctuation: true,
      allowLatinWrap: true,
    });
    expect(back.content![0]!.content![0]!.text).toBe('均等割り付け distributed text');
  });
});

describe('tab stops', () => {
  test('normalizes, dedupes, sorts and renders CSS', () => {
    const format = normalizeParagraphFormat({
      tabStops: [
        { positionCm: 7.62, alignment: 'right', leader: 'dots' },
        { positionCm: 2.54, alignment: 'left', leader: 'none' },
        { positionCm: 2.54, alignment: 'center', leader: 'dashes' },
        { positionCm: 99, alignment: 'bogus', leader: 'bogus' },
        { positionCm: 'nope' },
      ],
    });
    expect(format.tabStops).toEqual([
      { positionCm: 2.54, alignment: 'left', leader: 'none' },
      { positionCm: 7.62, alignment: 'right', leader: 'dots' },
      { positionCm: 30, alignment: 'left', leader: 'none' },
    ]);
    expect(paragraphFormatStyle(format)).toContain('tab-size: 2.54cm');
    // JSON-string form from HTML data attrs.
    expect(
      normalizeParagraphFormat({
        tabStops: '[{"positionCm":5.08,"alignment":"decimal","leader":"underline"}]',
      }).tabStops,
    ).toEqual([{ positionCm: 5.08, alignment: 'decimal', leader: 'underline' }]);
    expect(normalizeParagraphFormat({ tabStops: 'not json' }).tabStops).toBeNull();
    expect(normalizeParagraphFormat({ tabStops: [] }).tabStops).toBeNull();
  });

  test('tab stops and tab characters round-trip through Typst', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: {
            tabStops: [
              { positionCm: 2.54, alignment: 'left', leader: 'none' },
              { positionCm: 12.7, alignment: 'right', leader: 'dots' },
            ],
          },
          content: [{ type: 'text', text: 'Name\tPage 3' }],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('tab-stops=2.54:left:none,12.70:right:dots');
    expect(source).toContain('#h(1.27cm)');
    const back = typstToTiptap(source).doc;
    expect(back.content![0]!.attrs?.tabStops).toEqual(doc.content[0]!.attrs.tabStops);
    const text = (back.content![0]!.content ?? []).map((node) => node.text ?? '').join('');
    expect(text).toBe('Name\tPage 3');
  });
});
