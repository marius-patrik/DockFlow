import { describe, expect, test } from 'bun:test';
import { analyseReferences } from '../../../packages/client/src/lib/document/analyse-references';
import { bibliographyEntries } from '../../../packages/client/src/lib/document/bibliography-entries';
import { buildAuthorities } from '../../../packages/client/src/lib/document/build-authorities';
import { buildIndex } from '../../../packages/client/src/lib/document/build-index';
import { collectCaptions } from '../../../packages/client/src/lib/document/collect-captions';
import { collectNotes } from '../../../packages/client/src/lib/document/collect-notes';
import { concordanceMarks } from '../../../packages/client/src/lib/document/concordance-marks';
import { convertNotes } from '../../../packages/client/src/lib/document/convert-notes';
import { formatBibliographyEntry } from '../../../packages/client/src/lib/document/format-bibliography-entry';
import { formatCitation } from '../../../packages/client/src/lib/document/format-citation';
import { normalizeSource } from '../../../packages/client/src/lib/document/normalize-source';
import { normalizeTocOptions } from '../../../packages/client/src/lib/document/normalize-toc-options';
import { noteMark } from '../../../packages/client/src/lib/document/note-mark';
import { DEFAULT_TOC_OPTIONS } from '../../../packages/client/src/lib/document/references';
import { swapNotes } from '../../../packages/client/src/lib/document/swap-notes';
import { tableOfFigures } from '../../../packages/client/src/lib/document/table-of-figures';
import { tocEntries } from '../../../packages/client/src/lib/document/toc-entries';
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

  test('autocaption settings: opt-in per type, Word positions, junk dropped', () => {
    const defaults = normalizeAutoCaptionSettings(undefined);
    expect(Object.values(defaults).every((rule) => !rule.enabled)).toBe(true);
    expect(defaults.table).toMatchObject({ label: 'Table', position: 'above' });
    expect(defaults.figure).toMatchObject({ label: 'Figure', position: 'below' });
    expect(defaults.equation.label).toBe('Equation');
    const fromRows = normalizeAutoCaptionSettings([
      { type: 'table', enabled: true, label: 'Tabulka', position: 'sideways' },
      { type: 'bogus', enabled: true },
      'junk',
    ]);
    expect(fromRows.table).toMatchObject({
      enabled: true,
      label: 'Tabulka',
      position: 'above',
    });
    expect(fromRows.figure.enabled).toBe(false);
    expect(autoCaptionForObject({ type: 'paragraph' }).reason).toBe('unknown-object');
    expect(autoCaptionForObject({ type: 'table' }).reason).toBe('disabled');
    const plan = autoCaptionForObject(
      { type: 'image', attrs: { name: 'cell-growth_chart.png' } },
      { figure: { enabled: true, numberFormat: 'roman-upper', includeChapter: true } },
    );
    expect(plan.caption).toMatchObject({
      label: 'Figure',
      text: 'cell growth chart',
      position: 'below',
      numberFormat: 'roman-upper',
      includeChapter: true,
    });
  });

  test('autocaption apply: per type, idempotent, existing and inline skipped', () => {
    const settings = {
      table: { enabled: true },
      figure: { enabled: true },
      equation: { enabled: true },
    };
    const source: TiptapNode = {
      type: 'doc',
      content: [
        heading(1, 'Results'),
        { type: 'table', content: [] },
        para({ type: 'image', attrs: { altText: 'Growth curve' } }),
        { type: 'equation', attrs: { latex: 'x^2' } },
        { type: 'documentCaption', attrs: { label: 'Figure', text: 'Hand placed' } },
        { type: 'image', attrs: { title: 'Covered by the caption above it' } },
        para(text('Inline '), { type: 'equation', attrs: { latex: 'y' } }, text(' here')),
        { type: 'documentChart', attrs: { title: 'Chart stays uncaptioned' } },
      ],
    };
    const once = applyAutoCaptions(source, settings);
    expect(once.added).toEqual([
      { objectType: 'table', label: 'Table', position: 'above', text: '' },
      { objectType: 'figure', label: 'Figure', position: 'below', text: 'Growth curve' },
      { objectType: 'equation', label: 'Equation', position: 'below', text: '' },
    ]);
    expect(once.skippedExisting).toBe(1);
    expect(once.skippedInline).toBe(1);
    expect(once.doc.content?.map((node) => node.type)).toEqual([
      'heading',
      'documentCaption',
      'table',
      'paragraph',
      'documentCaption',
      'equation',
      'documentCaption',
      'documentCaption',
      'image',
      'paragraph',
      'documentChart',
    ]);
    // Numbering derives from the inserted captions in document order.
    expect(collectCaptions(once.doc).map((caption) => caption.display)).toEqual([
      'Table 1',
      'Figure 1: Growth curve',
      'Equation 1',
      'Figure 2: Hand placed',
    ]);
    const twice = applyAutoCaptions(once.doc, settings);
    expect(twice.added).toEqual([]);
    expect(twice.doc).toEqual(once.doc);
    // The input document is not mutated.
    expect(source.content).toHaveLength(8);
  });
});

describe('cross-reference to caption (§7)', () => {
  const captionDoc: TiptapNode = {
    type: 'doc',
    content: [
      heading(1, 'Chapter one'),
      {
        type: 'documentCaption',
        attrs: { label: 'Figure', text: 'Diagram', includeChapter: true },
      },
      para(text('See it above.')),
      { type: 'documentCaption', attrs: { label: 'Figure', text: 'Second', includeChapter: true } },
      {
        type: 'documentCaption',
        attrs: { label: 'Listing', text: 'Code', numberFormat: 'roman-upper' },
      },
      { type: 'documentCaption', attrs: { label: 'Table', text: 'Data', excludeLabel: true } },
      { type: 'documentCaption', attrs: { label: 'Figure', text: '' } },
    ],
  };

  test('caption targets carry derived label+number (chapter, custom, roman, exclude-label)', () => {
    const targets = captionCrossReferenceTargets(captionDoc);
    expect(targets.map((t) => [t.id, t.type, t.label, t.text, t.number])).toEqual([
      ['caption-1', 'caption', 'Figure 1-1', 'Diagram', 1],
      ['caption-2', 'caption', 'Figure 1-2', 'Second', 2],
      ['caption-3', 'caption', 'Listing I', 'Code', 1],
      ['caption-4', 'caption', '1', 'Data', 1],
      ['caption-5', 'caption', 'Figure 3', '', 3],
    ]);
    const orders = targets.map((t) => t.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  test('insert-as display modes work for caption targets', () => {
    const [first] = captionCrossReferenceTargets(captionDoc);
    expect(crossReferenceDisplay(first!, 'full')).toBe('Figure 1-1 Diagram');
    expect(crossReferenceDisplay(first!, 'label-number')).toBe('Figure 1-1');
    expect(crossReferenceDisplay(first!, 'text-only')).toBe('Diagram');
    expect(crossReferenceDisplay(first!, 'above-below', first!.order + 10)).toBe(
      'Figure 1-1 above',
    );
    expect(crossReferenceDisplay(first!, 'above-below', 0)).toBe('Figure 1-1 below');
  });

  test('merged collector interleaves captions with other targets in document order', () => {
    const all = collectAllCrossReferenceTargets(captionDoc);
    expect(all.filter((t) => t.type === 'caption')).toHaveLength(5);
    expect(all[0]?.type).toBe('heading');
    const orders = all.map((t) => t.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
    expect(collectAllCrossReferenceTargets({ type: 'doc', content: [] })).toEqual([]);
  });
});
