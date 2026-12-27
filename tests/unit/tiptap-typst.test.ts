import { describe, expect, test } from 'bun:test';
import { DEFAULT_PAGE_SETUP } from '../../src/lib/document-types';
import {
  escapeTypst,
  parseTypstInlines,
  tiptapToTypst,
  typstPreamble,
  typstToTiptap,
  withTypstPreamble,
} from '../../src/server/tiptap-typst';

describe('tiptap-typst barrel', () => {
  test('escapeTypst escapes markup specials', () => {
    expect(escapeTypst('a #b *c* [d]')).toBe('a \\#b \\*c\\* \\[d\\]');
  });

  test('preamble carries page setup and is not duplicated', () => {
    const preamble = typstPreamble(DEFAULT_PAGE_SETUP);
    expect(preamble).toContain('#set page(');
    const full = withTypstPreamble('Hello', DEFAULT_PAGE_SETUP);
    expect(withTypstPreamble(full, DEFAULT_PAGE_SETUP)).toBe(full);
  });

  test('serialize/parse round-trip keeps heading and marks', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Title' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' plain' },
          ],
        },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    const parsed = typstToTiptap(source);
    expect(parsed.doc.content?.[0]?.type).toBe('heading');
    expect(JSON.stringify(parsed.doc)).toContain('"bold"');
  });

  test('parseTypstInlines parses emphasis', () => {
    const nodes = parseTypstInlines('a *b* c');
    expect(nodes.some((node) => node.marks?.some((mark) => mark.type === 'bold'))).toBe(true);
  });
});
