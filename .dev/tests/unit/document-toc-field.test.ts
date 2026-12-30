import { describe, expect, test } from 'bun:test';
import {
  collectTcFields,
  collectTocFieldEntries,
  normalizeTocField,
  parseTcField,
  parseTocField,
  serializeTcField,
  serializeTocField,
  tcFieldFromMark,
  tcMarkFromField,
  tocFieldFromOptions,
  tocFieldIssues,
  tocOptionsFromField,
  tocStyleLevel,
} from '../../../packages/client/src/lib/document/toc-field';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const heading = (level: number, text: string, attrs = {}): TiptapNode => ({
  type: 'heading',
  attrs: { level, ...attrs },
  content: [{ type: 'text', text }],
});
const para = (text: string, attrs = {}): TiptapNode => ({
  type: 'paragraph',
  attrs,
  content: [{ type: 'text', text }],
});

describe('TOC field parse/serialize', () => {
  test('full instruction round-trips canonically', () => {
    const instruction =
      'TOC \\o "1-3" \\t "Heading 1,1,Custom Title,2" \\u \\f "a" \\l "1-2" \\h \\n "3-3" \\p "...." \\b Scope \\w \\z';
    const parsed = parseTocField(instruction);
    expect(parsed.issues).toEqual([]);
    expect(parsed.field?.outlineLevels).toEqual({ from: 1, to: 3 });
    expect(parsed.field?.styleLevels).toEqual([
      { style: 'Heading 1', level: 1 },
      { style: 'Custom Title', level: 2 },
    ]);
    expect(parsed.field?.useOutlineLevels).toBe(true);
    expect(parsed.field?.tcIdentifier).toBe('a');
    expect(parsed.field?.tcLevels).toEqual({ from: 1, to: 2 });
    expect(parsed.field?.omitPageLevels).toEqual({ from: 3, to: 3 });
    expect(serializeTocField(parsed.field)).toBe(
      'TOC \\o "1-3" \\t "Heading 1,1,Custom Title,2" \\u \\f "a" \\l "1-2" \\h \\n "3" \\p "...." \\b Scope \\w \\z',
    );
  });

  test('bare TOC, optional \\f/\\n arguments, case-insensitive name', () => {
    expect(parseTocField('TOC').field).toEqual(normalizeTocField({}));
    expect(serializeTocField({})).toBe('TOC');
    const parsed = parseTocField('toc \\f \\h \\n');
    expect(parsed.issues).toEqual([]);
    expect(parsed.field?.useTcFields).toBe(true);
    expect(parsed.field?.tcIdentifier).toBe('');
    expect(parsed.field?.hyperlinks).toBe(true);
    expect(parsed.field?.omitPageLevels).toBe('all');
    expect(serializeTocField(parsed.field)).toBe('TOC \\f \\h \\n');
  });

  test('caption/sequence switches round-trip', () => {
    const instruction = 'TOC \\c "Figure" \\s Chapter \\d "-"';
    const parsed = parseTocField(instruction);
    expect(parsed.issues).toEqual([]);
    expect(serializeTocField(parsed.field)).toBe(instruction);
  });

  test('malformed instructions refuse with named issues', () => {
    for (const [instruction, fragment] of [
      ['INDEX \\o "1-3"', 'not a TOC'],
      ['TOC \\o "3-1"', 'start exceeds end'],
      ['TOC \\o "1-10"', 'level range'],
      ['TOC \\t "Only Style"', 'style,level pairs'],
      ['TOC \\t "A,0"', 'must be 1-9'],
      ['TOC \\t "A,1,a,2"', 'mapped twice'],
      ['TOC \\o', 'requires an argument'],
      ['TOC \\h \\h', 'duplicate switch'],
      ['TOC \\q "x"', 'unsupported switch'],
      ['TOC "stray"', 'unexpected argument'],
      ['TOC \\l "1-2"', 'without \\f'],
      ['TOC \\o "1-3', 'unterminated'],
    ] as const) {
      const parsed = parseTocField(instruction);
      expect(parsed.field).toBeNull();
      expect(parsed.issues.join(' ')).toContain(fragment);
    }
  });

  test('normalize dedupes styles, clamps levels, swaps ranges', () => {
    const field = normalizeTocField({
      outlineLevels: { from: 5, to: 2 },
      styleLevels: [
        { style: ' Title ', level: 99 },
        { style: 'title', level: 1 },
        { style: '', level: 1 },
        'junk',
      ],
      tcIdentifier: ' a ',
    });
    expect(field.outlineLevels).toEqual({ from: 2, to: 5 });
    expect(field.styleLevels).toEqual([{ style: 'Title', level: 9 }]);
    expect(field.tcIdentifier).toBe('a');
    expect(tocFieldIssues({ styleLevels: [{ style: 'A,B', level: 1 }] })).toEqual([
      "style name contains ',' separator: A,B",
    ]);
    expect(tocStyleLevel(field, 'TITLE')).toBe(9);
    expect(tocStyleLevel(field, 'missing')).toBeNull();
  });

  test('seeded serialize→parse round-trip property', () => {
    let seed = 42;
    const rand = (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let round = 0; round < 200; round += 1) {
      const from = 1 + rand(9);
      const field = normalizeTocField({
        outlineLevels: rand(2) ? { from, to: from + rand(10 - from) } : null,
        styleLevels: Array.from({ length: rand(4) }, (_, i) => ({
          style: `Style ${round}-${i}`,
          level: 1 + rand(9),
        })),
        useOutlineLevels: rand(2) === 1,
        useTcFields: true,
        tcIdentifier: rand(2) ? 'a' : '',
        tcLevels: rand(2) ? { from: 1, to: 1 + rand(9) } : null,
        hyperlinks: rand(2) === 1,
        omitPageLevels: rand(3) === 0 ? 'all' : rand(2) ? { from: 2, to: 3 } : null,
        separator: rand(2) ? '....' : '',
        bookmark: rand(2) ? 'Scope' : '',
        preserveTabs: rand(2) === 1,
        hideInWebLayout: rand(2) === 1,
      });
      expect(tocFieldIssues(field)).toEqual([]);
      const parsed = parseTocField(serializeTocField(field));
      expect(parsed.issues).toEqual([]);
      expect(parsed.field).toEqual(field);
    }
  });
});

describe('TC field parse/serialize', () => {
  test('round-trips text, identifier, level, omit-page', () => {
    const parsed = parseTcField('TC "Marked \\"entry\\"" \\f "a" \\l 2 \\n');
    expect(parsed.issues).toEqual([]);
    expect(parsed.field).toEqual({
      text: 'Marked "entry"',
      identifier: 'a',
      level: 2,
      omitPageNumber: true,
    });
    expect(serializeTcField(parsed.field)).toBe('TC "Marked \\"entry\\"" \\f "a" \\l 2 \\n');
    expect(serializeTcField({ text: 'Plain', level: 1 })).toBe('TC "Plain"');
    expect(serializeTcField({ text: '  ' })).toBe('');
  });

  test('malformed TC refuses with named issues', () => {
    for (const [instruction, fragment] of [
      ['TC', 'missing entry text'],
      ['TC "x" \\l 0', 'must be 1-9'],
      ['TC "x" \\f', 'requires an argument'],
      ['TC "x" \\n \\n', 'duplicate switch'],
      ['TC "x" \\q', 'unsupported switch'],
      ['XE "x"', 'not a TC'],
    ] as const) {
      const parsed = parseTcField(instruction);
      expect(parsed.field).toBeNull();
      expect(parsed.issues.join(' ')).toContain(fragment);
    }
  });

  test('mark conversion names identifier/omit losses', () => {
    const field = tcFieldFromMark({
      text: 'Entry',
      level: 3,
      identifier: 'a',
      omitPageNumber: true,
    });
    expect(field).toEqual({ text: 'Entry', identifier: 'a', level: 3, omitPageNumber: true });
    const back = tcMarkFromField(field);
    expect(back.mark).toEqual({ text: 'Entry', level: 3 });
    expect(back.losses).toEqual(['\\f identifier a', '\\n omit page number']);
  });
});

describe('editor options conversion', () => {
  test('options → field → options preserves shared switches, names losses', () => {
    const { field, losses } = tocFieldFromOptions({
      levels: 4,
      hyperlinks: true,
      showPageNumbers: false,
      style: 'modern',
      leader: 'dashes',
      title: 'Obsah',
    });
    expect(serializeTocField(field)).toBe('TOC \\o "1-4" \\u \\f \\h \\n');
    expect(losses).toEqual(['TOC format style modern', 'tab leader dashes', 'TOC title Obsah']);
    const back = tocOptionsFromField(field);
    expect(back.options.levels).toBe(4);
    expect(back.options.hyperlinks).toBe(true);
    expect(back.options.showPageNumbers).toBe(false);
    expect(back.losses).toEqual([]);
  });

  test('field-only switches are named losses back to options', () => {
    const { options, losses } = tocOptionsFromField(
      parseTocField('TOC \\o "2-4" \\t "Custom,1" \\f "a" \\l "1-2" \\b Scope').field,
    );
    expect(options.levels).toBe(4);
    expect(losses).toContain('\\t style-to-level mapping');
    expect(losses).toContain('\\f TC identifier filter a');
    expect(losses).toContain('\\b bookmark scope Scope');
    expect(losses).toContain('\\o outline levels start at 2');
  });
});

describe('collectTocFieldEntries', () => {
  const doc: TiptapNode = {
    type: 'doc',
    content: [
      heading(1, 'Intro'),
      para('Custom styled', { styleName: 'My Title' }),
      heading(2, 'Methods', { styleName: 'My Title' }),
      heading(5, 'Too deep'),
      para('Outline para', { outlineLevel: 2 }),
      para('Body text'),
      {
        type: 'paragraph',
        content: [
          { type: 'tocEntryMark', attrs: { text: 'TC alpha', level: 1, identifier: 'a' } },
          { type: 'tocEntryMark', attrs: { text: 'TC beta', level: 3, identifier: 'b' } },
          { type: 'tocEntryMark', attrs: { text: 'TC plain', level: 2, omitPageNumber: true } },
        ],
      },
      { type: 'documentCaption', attrs: { label: 'Figure', text: 'Diagram' } },
      { type: 'documentCaption', attrs: { label: 'Table', text: 'Data' } },
    ],
  };

  test('style mapping wins, outline/TC filters apply, omit-page honoured', () => {
    const field = parseTocField(
      'TOC \\o "1-3" \\t "My Title,1" \\u \\f "a" \\l "1-2" \\n "1"',
    ).field;
    const entries = collectTocFieldEntries(doc, field);
    expect(entries.map((e) => [e.level, e.text, e.source, e.omitPageNumber])).toEqual([
      [1, 'Intro', 'heading', true],
      [1, 'Custom styled', 'style', true],
      [1, 'Methods', 'style', true],
      [2, 'Outline para', 'outline', false],
      [1, 'TC alpha', 'tc', true],
    ]);
  });

  test('bare TOC defaults to heading levels 1-3, no TC/style collection', () => {
    const entries = collectTocFieldEntries(doc, parseTocField('TOC').field);
    expect(entries.map((e) => e.text)).toEqual(['Intro', 'Methods']);
  });

  test('unfiltered \\f collects every TC mark; collectTcFields lists them', () => {
    const entries = collectTocFieldEntries(doc, parseTocField('TOC \\f').field);
    expect(entries.map((e) => [e.text, e.omitPageNumber])).toEqual([
      ['TC alpha', false],
      ['TC beta', false],
      ['TC plain', true],
    ]);
    expect(collectTcFields(doc).map((f) => f.text)).toEqual(['TC alpha', 'TC beta', 'TC plain']);
  });

  test('\\c collects only captions of that label', () => {
    const entries = collectTocFieldEntries(doc, parseTocField('TOC \\c "Figure"').field);
    expect(entries).toEqual([
      {
        level: 1,
        text: 'Figure: Diagram',
        slug: 'figure-diagram',
        source: 'caption',
        omitPageNumber: false,
      },
    ]);
  });

  test('\\b scopes collection to the bookmarked subtree', () => {
    const scoped: TiptapNode = {
      type: 'doc',
      content: [
        heading(1, 'Outside'),
        {
          type: 'section',
          attrs: { bookmark: 'Scope' },
          content: [heading(1, 'Inside'), heading(2, 'Nested')],
        },
        heading(1, 'After'),
      ],
    };
    const entries = collectTocFieldEntries(scoped, parseTocField('TOC \\o "1-3" \\b Scope').field);
    expect(entries.map((e) => e.text)).toEqual(['Inside', 'Nested']);
  });
});
