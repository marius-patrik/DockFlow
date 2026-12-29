import { describe, expect, test } from 'bun:test';
import {
  analyseReferences,
  bibliographyEntries,
  buildAuthorities,
  buildIndex,
  collectCaptions,
  collectNotes,
  concordanceMarks,
  convertNotes,
  DEFAULT_TOC_OPTIONS,
  formatBibliographyEntry,
  formatCitation,
  normalizeSource,
  normalizeTocOptions,
  noteMark,
  swapNotes,
  tableOfFigures,
  tocEntries,
} from '../../../packages/client/src/lib/document/references';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const heading = (level: number, text: string): TiptapNode => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text }],
});
const para = (...content: TiptapNode[]): TiptapNode => ({ type: 'paragraph', content });
const text = (t: string): TiptapNode => ({ type: 'text', text: t });

const doc: TiptapNode = {
  type: 'doc',
  content: [
    heading(1, 'Úvod do tématu'),
    para(
      text('Text'),
      { type: 'footnoteReference', attrs: { id: 'n1', kind: 'footnote', text: 'First note' } },
      { type: 'indexMark', attrs: { main: 'Žluťoučký', sub: 'kůň' } },
    ),
    heading(2, 'Methods'),
    heading(4, 'Too deep'),
    para({ type: 'tocEntryMark', attrs: { text: 'Marked entry', level: 2 } }),
    { type: 'documentCaption', attrs: { label: 'Figure', text: 'Diagram', includeChapter: true } },
    { type: 'documentCaption', attrs: { label: 'Figure', text: 'Second' } },
    { type: 'documentCaption', attrs: { label: 'Table', text: 'Data' } },
    para(
      {
        type: 'citation',
        attrs: {
          source: {
            id: 'smith2020',
            type: 'book',
            authors: ['Smith, John', 'Doe, Jane'],
            title: 'On Things',
            year: '2020',
            publisher: 'Acme',
            city: 'Praha',
          },
        },
      },
      {
        type: 'footnoteReference',
        attrs: { id: 'n2', kind: 'endnote', text: 'End note', customMark: '§' },
      },
      {
        type: 'authorityMark',
        attrs: { category: 'Cases', longCitation: 'Smith v. Doe, 1 U.S. 1' },
      },
    ),
  ],
};

describe('document references', () => {
  test('toc from headings, TC marks, levels cap, junk options', () => {
    const entries = tocEntries(doc, DEFAULT_TOC_OPTIONS);
    expect(entries.map((e) => e.text)).toEqual(['Úvod do tématu', 'Methods', 'Marked entry']);
    expect(entries[0]?.slug).toBe('uvod-do-tematu');
    expect(normalizeTocOptions({ levels: 99, style: 'junk' }).levels).toBe(9);
    expect(normalizeTocOptions(null).style).toBe('classic');
  });

  test('notes numbering, formats, convert and swap', () => {
    const notes = collectNotes(doc);
    expect(notes).toHaveLength(2);
    expect(notes[0]?.mark).toBe('1');
    expect(notes[1]?.mark).toBe('§');
    expect(noteMark(3, 'roman-lower')).toBe('iv');
    expect(noteMark(27, 'letter')).toBe('ab');
    expect(noteMark(1, 'symbol')).toBe('†');
    const converted = convertNotes(doc, 'endnote', ['n1']);
    expect(converted.converted).toBe(1);
    expect(collectNotes(converted.doc).every((n) => n.kind === 'endnote')).toBe(true);
    const swapped = swapNotes(doc);
    expect(collectNotes(swapped).map((n) => n.kind)).toEqual(['endnote', 'footnote']);
  });

  test('captions numbering, chapter prefix, table of figures', () => {
    const captions = collectCaptions(doc);
    expect(captions.map((c) => c.display)).toEqual([
      'Figure 1-1: Diagram',
      'Figure 2: Second',
      'Table 1: Data',
    ]);
    expect(tableOfFigures(doc).map((e) => e.text)).toHaveLength(2);
  });

  test('citations and bibliography styles', () => {
    const source = normalizeSource({
      authors: 'Smith, John; Doe, Jane',
      title: 'On Things',
      year: '2020',
      publisher: 'Acme',
      city: 'Praha',
    });
    expect(formatCitation(source, 'apa')).toBe('(Smith & Doe, 2020)');
    expect(formatCitation(source, 'apa', { pages: '12', suppressAuthor: true })).toBe(
      '(2020, p. 12)',
    );
    expect(formatCitation(source, 'ieee', {}, 3)).toBe('[3]');
    expect(formatBibliographyEntry(source, 'apa')).toContain('Smith, J., & Doe, J. (2020).');
    expect(formatBibliographyEntry(source, 'mla')).toContain('Smith, John, and Jane Doe.');
    const bib = bibliographyEntries(doc, 'apa');
    expect(bib).toHaveLength(1);
    expect(bib[0]?.text).toContain('On Things');
  });

  test('index, concordance, authorities, analysis', () => {
    const index = buildIndex([
      { main: 'Zebra', sub: '', crossReference: '', pageRange: false },
      { main: 'Ábel', sub: 'b', crossReference: '', pageRange: false },
      { main: 'Ábel', sub: 'a', crossReference: 'see Zebra', pageRange: true },
    ]);
    expect(index.map((e) => e.main)).toEqual(['Ábel', 'Zebra']);
    expect(index[0]?.subentries.map((s) => s.sub)).toEqual(['a', 'b']);
    const marks = concordanceMarks(doc, 'methods\núvod\tIntroduction');
    expect(marks[0]?.occurrences).toBe(1);
    expect(marks[1]?.entry).toBe('Introduction');
    const authorities = buildAuthorities(
      Array.from({ length: 5 }, () => ({
        category: 'Cases',
        longCitation: 'Smith v. Doe',
        shortCitation: 'Smith',
      })),
    );
    expect(authorities[0]?.entries[0]?.passim).toBe(true);
    const analysis = analyseReferences(doc);
    expect(analysis.sources).toHaveLength(1);
    expect(analysis.index[0]?.main).toBe('Žluťoučký');
    expect(analysis.authorities).toHaveLength(1);
  });
});
