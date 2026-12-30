import { describe, expect, test } from 'bun:test';
import {
  citationNodeStaticText,
  convertCitationsToStaticText,
  normalizeCitationStaticOptions,
} from '../../../packages/client/src/lib/document/citation-static';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const smith = {
  id: 'smith2020',
  type: 'book',
  authors: ['Smith, John', 'Doe, Jane'],
  title: 'On Things',
  year: '2020',
  publisher: 'Acme',
};
const jones = {
  id: 'jones2021',
  type: 'journal',
  authors: ['Jones, Amy'],
  title: 'Later Work',
  year: '2021',
  journal: 'Journal of Things',
};
const cite = (source: unknown, attrs: Record<string, unknown> = {}): TiptapNode => ({
  type: 'citation',
  attrs: { source, ...attrs },
});
const para = (...content: TiptapNode[]): TiptapNode => ({ type: 'paragraph', content });
const text = (t: string): TiptapNode => ({ type: 'text', text: t });

const doc: TiptapNode = {
  type: 'doc',
  content: [
    para(text('First '), cite(smith), text(' then '), cite(jones, { style: 'mla', pages: '7' })),
    para(text('Again '), cite(smith, { pages: '12' })),
    { type: 'documentBibliography', attrs: { style: 'apa', title: 'References' } },
  ],
};

const textsOf = (node: TiptapNode): string[] => [
  ...(node.type === 'text' && node.text ? [node.text] : []),
  ...(node.content ?? []).flatMap(textsOf),
];

describe('convert citation to static text', () => {
  test('converts every citation with per-node style and options', () => {
    const result = convertCitationsToStaticText(doc);
    expect(result.converted).toEqual([
      { occurrence: 0, sourceId: 'smith2020', style: 'apa', text: '(Smith & Doe, 2020)' },
      { occurrence: 1, sourceId: 'jones2021', style: 'mla', text: '(Jones 7)' },
      { occurrence: 2, sourceId: 'smith2020', style: 'apa', text: '(Smith & Doe, 2020, p. 12)' },
    ]);
    expect(result.remainingCitations).toBe(0);
    expect(result.bibliographyNodes).toBe(1);
    expect(textsOf(result.doc)).toContain('(Smith & Doe, 2020)');
  });

  test('style override wins over node style; suppress/prefix/suffix honoured', () => {
    const node = cite(smith, {
      style: 'mla',
      suppressAuthor: true,
      prefix: 'see',
      suffix: 'for detail',
    });
    expect(citationNodeStaticText(node, 'apa')?.text).toBe('see (2020) for detail');
    expect(citationNodeStaticText(text('x'))).toBeNull();
  });

  test('IEEE numbers follow first-citation order of distinct sources', () => {
    const result = convertCitationsToStaticText(doc, { style: 'ieee' });
    expect(result.converted.map((c) => c.text)).toEqual(['[1]', '[2]', '[1]']);
    const partial = convertCitationsToStaticText(doc, {
      style: 'ieee',
      occurrences: [1],
    });
    expect(partial.converted.map((c) => c.text)).toEqual(['[2]']);
    expect(partial.remainingCitations).toBe(2);
  });

  test('selection by source and occurrence intersects; empty converts nothing', () => {
    const bySource = convertCitationsToStaticText(doc, { sourceIds: ['smith2020'] });
    expect(bySource.converted.map((c) => c.occurrence)).toEqual([0, 2]);
    expect(bySource.remainingCitations).toBe(1);
    const both = convertCitationsToStaticText(doc, {
      sourceIds: ['smith2020'],
      occurrences: [1, 2],
    });
    expect(both.converted.map((c) => c.occurrence)).toEqual([2]);
    const none = convertCitationsToStaticText(doc, { sourceIds: [] });
    expect(none.converted).toEqual([]);
    expect(none.remainingCitations).toBe(3);
  });

  test('marks carry onto the text node and input is not mutated', () => {
    const marked: TiptapNode = {
      type: 'doc',
      content: [para({ ...cite(smith), marks: [{ type: 'italic' }] })],
    };
    const before = JSON.stringify(marked);
    const result = convertCitationsToStaticText(marked);
    expect(JSON.stringify(marked)).toBe(before);
    expect(result.doc.content?.[0]?.content?.[0]).toEqual({
      type: 'text',
      text: '(Smith & Doe, 2020)',
      marks: [{ type: 'italic' }],
    });
  });

  test('idempotent and converted + remaining equals the citation count', () => {
    const once = convertCitationsToStaticText(doc, { occurrences: [0] });
    expect(once.converted.length + once.remainingCitations).toBe(3);
    const twice = convertCitationsToStaticText(once.doc, { occurrences: [0] });
    // Occurrence 0 is now the Jones citation: selection is positional.
    expect(twice.converted.map((c) => c.sourceId)).toEqual(['jones2021']);
    const full = convertCitationsToStaticText(doc);
    const again = convertCitationsToStaticText(full.doc);
    expect(again.converted).toEqual([]);
    expect(again.remainingCitations).toBe(0);
    expect(again.doc).toEqual(full.doc);
  });

  test('junk options normalise; junk citation source still converts', () => {
    expect(
      normalizeCitationStaticOptions({
        style: 'bogus',
        sourceIds: ['smith2020', 42, ''],
        occurrences: [0, -1, 1.5, '2'],
      }),
    ).toEqual({ sourceIds: ['smith2020'], occurrences: [0, 2] });
    expect(normalizeCitationStaticOptions(null)).toEqual({});
    const result = convertCitationsToStaticText({
      type: 'doc',
      content: [para(cite(null), cite({ title: 'Anonymous Notes' }))],
    });
    expect(result.converted.map((c) => c.text)).toEqual(['(n.d.)', '("Anonymous Notes", n.d.)']);
  });
});
