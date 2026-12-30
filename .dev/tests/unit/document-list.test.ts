import { describe, expect, test } from 'bun:test';
import { listFormatStyle } from '../../../packages/client/src/lib/document/list-format-style';
import { toRoman } from '../../../packages/client/src/lib/document/list-format-to-roman';
import { listMarkerLabel } from '../../../packages/client/src/lib/document/list-marker-label';
import { normalizeListFormat } from '../../../packages/client/src/lib/document/normalize-list-format';
import { toAlpha } from '../../../packages/client/src/lib/document/to-alpha';
import { typstListSetRule } from '../../../packages/client/src/lib/document/typst-list-set-rule';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

const para = (text: string) => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});
const item = (text: string, nested?: unknown) => ({
  type: 'listItem',
  content: nested ? [para(text), nested] : [para(text)],
});
const docWith = (list: unknown) => ({ type: 'doc', content: [list] });

describe('list format', () => {
  test('normalizes attrs and rejects bogus values', () => {
    const format = normalizeListFormat({
      listStyle: 'check',
      bulletSymbol: '❖',
      multilevel: true,
      start: 3.6,
    });
    expect(format.bulletStyle).toBe('check');
    expect(format.numberFormat).toBeNull();
    expect(format.bulletSymbol).toBe('❖');
    expect(format.multilevel).toBe(true);
    expect(format.start).toBe(4);
    expect(normalizeListFormat({ listStyle: 'nope' }).bulletStyle).toBeNull();
    expect(normalizeListFormat({ bulletSymbol: 'too-long' }).bulletSymbol).toBeNull();
    expect(normalizeListFormat(undefined).start).toBeNull();
  });

  test('marker labels for numbering formats and multilevel', () => {
    expect(toRoman(14)).toBe('XIV');
    expect(toAlpha(28)).toBe('ab');
    const base = normalizeListFormat({});
    expect(listMarkerLabel(base, true, [3])).toBe('3.');
    expect(
      listMarkerLabel(normalizeListFormat({ listStyle: 'lowerAlpha', start: 3 }), true, [2]),
    ).toBe('d)');
    expect(listMarkerLabel(normalizeListFormat({ listStyle: 'padded' }), true, [7])).toBe('07.');
    expect(listMarkerLabel(normalizeListFormat({ multilevel: true }), true, [2, 3, 1])).toBe(
      '2.3.1.',
    );
    expect(listMarkerLabel(normalizeListFormat({ listStyle: 'check' }), false, [1])).toBe('✓');
    expect(listMarkerLabel(normalizeListFormat({ bulletSymbol: '§' }), false, [1])).toBe('§');
  });

  test('editor CSS and typst set rules', () => {
    expect(listFormatStyle(normalizeListFormat({ listStyle: 'check' }), false)).toBe(
      'list-style-type: "✓ "',
    );
    expect(listFormatStyle(normalizeListFormat({ listStyle: 'lowerRoman' }), true)).toBe(
      'list-style-type: lower-roman',
    );
    expect(typstListSetRule(normalizeListFormat({}), false)).toBeNull();
    expect(typstListSetRule(normalizeListFormat({ listStyle: 'arrow' }), false)).toBe(
      '#set list(marker: [➤])',
    );
    expect(typstListSetRule(normalizeListFormat({ listStyle: 'lowerAlpha', start: 3 }), true)).toBe(
      '#set enum(numbering: "a)", start: 3)',
    );
    expect(typstListSetRule(normalizeListFormat({ multilevel: true }), true)).toBe(
      '#set enum(numbering: "1.1.", full: true)',
    );
  });

  test('plain lists stay bare markup and round-trip nested', () => {
    const nested = {
      type: 'bulletList',
      content: [item('Outer', { type: 'bulletList', content: [item('Inner')] }), item('Second')],
    };
    const { source } = tiptapToTypst(docWith(nested));
    expect(source).toBe('- Outer\n  - Inner\n- Second\n');
    const back = typstToTiptap(source).doc;
    const list = back.content?.[0];
    expect(list?.content).toHaveLength(2);
    expect(list?.content?.[0]?.content?.[1]?.type).toBe('bulletList');
  });

  test('styled bullet and numbered lists round-trip through typst', () => {
    const bullets = {
      type: 'bulletList',
      attrs: { listStyle: 'check' },
      content: [item('Done'), item('Also done')],
    };
    const bulletSource = tiptapToTypst(docWith(bullets)).source;
    expect(bulletSource).toContain('#set list(marker: [✓])');
    const bulletBack = typstToTiptap(bulletSource).doc as {
      content: Array<{ attrs?: Record<string, unknown> }>;
    };
    expect(bulletBack.content[0]!.attrs).toEqual({ listStyle: 'check' });

    const numbered = {
      type: 'orderedList',
      attrs: { listStyle: 'lowerAlpha', start: 3 },
      content: [item('Third'), item('Fourth')],
    };
    const numberedSource = tiptapToTypst(docWith(numbered)).source;
    expect(numberedSource).toContain('#set enum(numbering: "a)", start: 3)');
    const numberedBack = typstToTiptap(numberedSource).doc as {
      content: Array<{ attrs?: Record<string, unknown> }>;
    };
    expect(numberedBack.content[0]!.attrs).toEqual({ listStyle: 'lowerAlpha', start: 3 });
  });

  test('multilevel ordered list round-trips with nesting intact', () => {
    const multilevel = {
      type: 'orderedList',
      attrs: { multilevel: true },
      content: [
        item('One', { type: 'orderedList', content: [item('One one'), item('One two')] }),
        item('Two'),
      ],
    };
    const { source } = tiptapToTypst(docWith(multilevel));
    expect(source).toContain('#set enum(numbering: "1.1.", full: true)');
    expect(source).toContain('  + One one');
    const back = typstToTiptap(source).doc as {
      content: Array<{
        attrs?: Record<string, unknown>;
        content: Array<{ content: Array<{ type: string; content?: unknown[] }> }>;
      }>;
    };
    expect(back.content[0]!.attrs).toEqual({ multilevel: true });
    const nested = back.content[0]!.content[0]!.content[1]!;
    expect(nested.type).toBe('orderedList');
    expect(nested.content).toHaveLength(2);
  });

  test('custom bullet symbol round-trips', () => {
    const custom = {
      type: 'bulletList',
      attrs: { bulletSymbol: '❖' },
      content: [item('Fancy')],
    };
    const { source } = tiptapToTypst(docWith(custom));
    const back = typstToTiptap(source).doc as {
      content: Array<{ attrs?: Record<string, unknown> }>;
    };
    expect(back.content[0]!.attrs).toEqual({ bulletSymbol: '❖' });
  });
});
