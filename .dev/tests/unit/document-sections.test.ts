import { describe, expect, test } from 'bun:test';
import { applySubdocumentOp } from '@/lib/document/apply-subdocument-op';
import { collectSections } from '@/lib/document/collect-sections';
import { deleteSectionBreak } from '@/lib/document/delete-section-break';
import { insertSectionBreak } from '@/lib/document/insert-section-break';
import { normalizeHeaderFooter } from '@/lib/document/normalize-header-footer';
import { normalizeSectionProperties } from '@/lib/document/normalize-section-properties';
import { normalizeSubdocuments } from '@/lib/document/normalize-subdocuments';
import { parseSectPrXml } from '@/lib/document/parse-sect-pr-xml';
import { resolvePageNumbering } from '@/lib/document/resolve-page-numbering';
import { sectPrXml } from '@/lib/document/sect-pr-xml';
import { sectionTypstClause } from '@/lib/document/section-typst-clause';
import { setLinkToPrevious } from '@/lib/document/set-link-to-previous';
import { setSectionStartType } from '@/lib/document/set-section-start-type';
import { DEFAULT_PAGE_SETUP, type TiptapNode } from '@/lib/document-types';

const para = (text: string): TiptapNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});
const doc = (...content: TiptapNode[]): TiptapNode => ({ type: 'doc', content });

describe('document sections (§12)', () => {
  test('collect: break carries ending section properties, final uses setup', () => {
    const d = doc(
      para('a'),
      {
        type: 'sectionBreak',
        attrs: {
          startType: 'continuous',
          properties: { marginCm: 1, orientation: 'landscape', columns: { count: 2 } },
        },
      },
      para('b'),
    );
    const sections = collectSections(d, DEFAULT_PAGE_SETUP);
    expect(sections).toHaveLength(2);
    expect(sections[0]?.effectiveSetup.marginCm).toBe(1);
    expect(sections[0]?.effectiveSetup.orientation).toBe('landscape');
    expect(sections[0]?.fromBlock).toBe(0);
    expect(sections[0]?.breakBlock).toBe(1);
    expect(sections[1]?.startType).toBe('continuous');
    expect(sections[1]?.effectiveSetup.marginCm).toBe(DEFAULT_PAGE_SETUP.marginCm);
    expect(sections[1]?.breakBlock).toBeNull();
  });

  test('junk properties normalise with caps, unknown keys dropped', () => {
    const props = normalizeSectionProperties({
      marginCm: 999,
      paper: 'tabloid',
      orientation: 'sideways',
      bogus: true,
      footnotePlacement: 'section-end',
    });
    expect(props.marginCm).toBe(20);
    expect(props.paper).toBeUndefined();
    expect(props.orientation).toBeUndefined();
    expect(props.footnotePlacement).toBe('section-end');
    expect('bogus' in props).toBe(false);
  });

  test('insert/delete: delete merges into following section formatting', () => {
    let d = doc(para('a'), para('b'));
    d = insertSectionBreak(d, 1, 'odd-page', { marginCm: 1 });
    expect(collectSections(d, DEFAULT_PAGE_SETUP)).toHaveLength(2);
    expect(collectSections(d, DEFAULT_PAGE_SETUP)[1]?.startType).toBe('odd-page');
    d = deleteSectionBreak(d, 0);
    const sections = collectSections(d, DEFAULT_PAGE_SETUP);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.effectiveSetup.marginCm).toBe(DEFAULT_PAGE_SETUP.marginCm);
    expect(d.content).toHaveLength(2);
  });

  test('start type change moves no content', () => {
    const d = insertSectionBreak(doc(para('a'), para('b')), 1, 'next-page');
    const changed = setSectionStartType(d, 0, 'even-page');
    expect(collectSections(changed, DEFAULT_PAGE_SETUP)[1]?.startType).toBe('even-page');
    expect(changed.content?.map((n) => n.type)).toEqual(['paragraph', 'sectionBreak', 'paragraph']);
  });

  test('link to previous inherits; unlink copies inherited config', () => {
    const header = normalizeHeaderFooter(null);
    header.header.center = 'Chapter header';
    header.linkToPrevious = false;
    const base = { ...DEFAULT_PAGE_SETUP, headerFooter: header };
    let d = doc(
      para('a'),
      { type: 'sectionBreak', attrs: { startType: 'next-page', properties: {} } },
      para('b'),
      { type: 'sectionBreak', attrs: { startType: 'next-page', properties: {} } },
      para('c'),
    );
    // Section 2 (index 1) inherits section 1 by default link.
    let sections = collectSections(d, base);
    expect(sections[1]?.linkedToPrevious).toBe(true);
    expect(sections[1]?.effectiveHeaderFooter.header.center).toBe('Chapter header');
    d = setLinkToPrevious(d, base, 0, false);
    sections = collectSections(d, base);
    expect(sections[1]?.linkedToPrevious).toBe(false);
    expect(sections[1]?.effectiveHeaderFooter.header.center).toBe('Chapter header');
    expect(sections[1]?.effectiveHeaderFooter.linkToPrevious).toBe(false);
  });

  test('page numbering: restart, continue, even/odd filler', () => {
    const roman = normalizeHeaderFooter(null);
    roman.linkToPrevious = false;
    roman.pageNumber = { ...roman.pageNumber, format: 'roman-lower', startAt: 1 };
    const restart = normalizeHeaderFooter(null);
    restart.linkToPrevious = false;
    restart.pageNumber = { ...restart.pageNumber, startAt: 1 };
    const d = doc(
      para('front'),
      {
        type: 'sectionBreak',
        attrs: { startType: 'odd-page', properties: { headerFooter: roman } },
      },
      para('body'),
      {
        type: 'sectionBreak',
        attrs: { startType: 'next-page', properties: { headerFooter: restart } },
      },
      para('appendix'),
    );
    const sections = collectSections(d, DEFAULT_PAGE_SETUP);
    const numbering = resolvePageNumbering(sections, [3, 10, 2]);
    expect(numbering[0]?.format).toBe('roman-lower');
    expect(numbering[0]?.lastDisplayed).toBe(3);
    // Section 2 starts odd: physical page 4 is even, so one filler.
    expect(numbering[1]?.fillerPages).toBe(1);
    expect(numbering[1]?.firstDisplayed).toBe(1);
    expect(numbering[1]?.lastDisplayed).toBe(10);
    expect(numbering[2]?.firstDisplayed).toBe(11);
  });

  test('sectPr XML round-trips type, size, margins, columns, numbering', () => {
    const config = normalizeHeaderFooter(null);
    config.differentFirstPage = true;
    config.pageNumber = { ...config.pageNumber, format: 'roman-upper', startAt: 5 };
    const d = doc(
      para('a'),
      {
        type: 'sectionBreak',
        attrs: {
          startType: 'continuous',
          properties: {
            paper: 'a5',
            orientation: 'landscape',
            marginCm: 1.5,
            columns: { count: 3, spacingCm: 1, lineBetween: true },
            headerFooter: config,
          },
        },
      },
      para('b'),
    );
    const section = collectSections(d, DEFAULT_PAGE_SETUP)[0];
    if (!section) throw new Error('section missing');
    const xml = sectPrXml({ ...section, startType: 'continuous' });
    const parsed = parseSectPrXml(xml);
    expect(parsed.startType).toBe('continuous');
    expect(parsed.properties.paper).toBe('a5');
    expect(parsed.properties.orientation).toBe('landscape');
    expect(parsed.properties.marginCm).toBeCloseTo(1.5, 1);
    expect(parsed.properties.columns?.count).toBe(3);
    expect(parsed.properties.columns?.lineBetween).toBe(true);
    expect(parsed.properties.headerFooter?.differentFirstPage).toBe(true);
    expect(parsed.properties.headerFooter?.pageNumber.format).toBe('roman-upper');
    expect(parsed.properties.headerFooter?.pageNumber.startAt).toBe(5);
  });

  test('typst clause: continuous has no pagebreak, odd-page targets odd', () => {
    const d = doc(
      para('a'),
      { type: 'sectionBreak', attrs: { startType: 'continuous', properties: {} } },
      para('b'),
      { type: 'sectionBreak', attrs: { startType: 'odd-page', properties: {} } },
      para('c'),
    );
    const sections = collectSections(d, DEFAULT_PAGE_SETUP);
    expect(sectionTypstClause(sections[1] as never)).toBe(
      '#set page(width: 21cm, height: 29.7cm, margin: 2.5cm)',
    );
    expect(sectionTypstClause(sections[2] as never)).toContain('#pagebreak(to: "odd")');
  });

  test('subdocuments: insert/expand/lock/merge/split/relink/remove', () => {
    let list = normalizeSubdocuments([{ path: '/a.docx' }, { junk: true }, { path: '/b.docx' }]);
    expect(list).toHaveLength(2);
    list = applySubdocumentOp(list, { kind: 'insert', path: '/c.docx', title: 'C' });
    expect(list).toHaveLength(3);
    const first = list[0] as (typeof list)[number];
    list = applySubdocumentOp(list, { kind: 'collapse', id: first.id });
    expect(list[0]?.expanded).toBe(false);
    list = applySubdocumentOp(list, { kind: 'lock', id: first.id });
    list = applySubdocumentOp(list, { kind: 'remove', id: first.id });
    expect(list).toHaveLength(3); // locked survives remove
    list = applySubdocumentOp(list, { kind: 'unlock', id: first.id });
    list = applySubdocumentOp(list, {
      kind: 'merge',
      ids: [first.id, (list[1] as (typeof list)[number]).id],
    });
    expect(list).toHaveLength(2);
    list = applySubdocumentOp(list, {
      kind: 'split',
      id: (list[0] as (typeof list)[number]).id,
      paths: ['/x.docx', '/y.docx'],
    });
    expect(list).toHaveLength(3);
    list = applySubdocumentOp(list, {
      kind: 'relink',
      id: (list[0] as (typeof list)[number]).id,
      path: '/moved.docx',
    });
    expect(list[0]?.path).toBe('/moved.docx');
  });

  test('balanceColumns: tallest column minimised, earlier column fuller on ties', () => {
    const even = balanceColumns([3, 1, 2, 2, 4], 2);
    expect(even.columns.map((c) => c.blocks)).toEqual([
      [0, 1, 2],
      [3, 4],
    ]);
    expect(even.columns.map((c) => c.height)).toEqual([6, 6]);
    expect(even.balancedHeight).toBe(6);
    expect(even.imbalance).toBe(0);
    // [2,2,2] cannot split evenly; Word fills the first column.
    const tied = balanceColumns([2, 2, 2], 2);
    expect(tied.columns.map((c) => c.blocks)).toEqual([[0, 1], [2]]);
    expect(tied.balancedHeight).toBe(4);
    expect(tied.imbalance).toBe(2);
    const three = balanceColumns([{ lines: 5 }, { lines: 5 }, { lines: 5 }, { lines: 5 }], 3);
    expect(three.columns.map((c) => c.height)).toEqual([10, 5, 5]);
    expect(balanceColumns([], 2).columns).toEqual([
      { blocks: [], height: 0 },
      { blocks: [], height: 0 },
    ]);
  });

  test('balanceColumns: manual column breaks and keep-with-next are honoured', () => {
    const manual = balanceColumns(
      [{ height: 1 }, { height: 1, columnBreakBefore: true }, { height: 1 }],
      2,
    );
    expect(manual.columns.map((c) => c.blocks)).toEqual([[0], [1, 2]]);
    // More manual breaks than columns adds columns instead of merging.
    const overflow = balanceColumns(
      [
        { height: 2 },
        { height: 2, columnBreakBefore: true },
        { height: 2, columnBreakBefore: true },
      ],
      2,
    );
    expect(overflow.columnCount).toBe(3);
    expect(overflow.columns.map((c) => c.blocks)).toEqual([[0], [1], [2]]);
    // Heading kept with its paragraph: not stranded at a column foot.
    const kept = balanceColumns(
      [{ height: 4 }, { height: 1, keepWithNext: true }, { height: 4 }, { height: 4 }],
      2,
    );
    expect(kept.columns.map((c) => c.blocks)).toEqual([[0, 1, 2], [3]]);
  });

  test('planSectionColumns: continuous break balances, next-page fills first', () => {
    const d = doc(
      para('a'),
      para('b'),
      para('c'),
      para('d'),
      {
        type: 'sectionBreak',
        attrs: { startType: 'continuous', properties: { columns: { count: 2 } } },
      },
      para('e'),
      para('f'),
      {
        type: 'sectionBreak',
        attrs: { startType: 'next-page', properties: { columns: { count: 2 } } },
      },
      para('g'),
    );
    const heights = [3, 1, 2, 2, 0, 4, 4, 0, 5];
    const plan = planSectionColumns(d, DEFAULT_PAGE_SETUP, heights, 5);
    // Section 0 (2 columns) ends at a continuous break: balanced.
    expect(plan[0]?.balanced).toBe(true);
    expect(plan[0]?.columns.map((c) => c.blocks)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(plan[0]?.columns.map((c) => c.height)).toEqual([4, 4]);
    // Section 1 ends at a next-page break: fills to capacity first.
    expect(plan[1]?.balanced).toBe(false);
    expect(plan[1]?.columns.map((c) => c.blocks)).toEqual([[5], [6]]);
    // Final single-column section flows as one column.
    expect(plan[2]?.columnCount).toBe(1);
    expect(plan[2]?.columns.map((c) => c.blocks)).toEqual([[8]]);
  });

  test('planSectionColumns: columnBreakBefore attr starts a new column', () => {
    const d = doc(
      para('a'),
      {
        type: 'paragraph',
        attrs: { columnBreakBefore: true },
        content: [{ type: 'text', text: 'b' }],
      },
      para('c'),
      {
        type: 'sectionBreak',
        attrs: { startType: 'continuous', properties: { columns: { count: 3 } } },
      },
      para('d'),
    );
    const plan = planSectionColumns(d, DEFAULT_PAGE_SETUP, [1, 1, 1, 0, 1]);
    expect(plan[0]?.balanced).toBe(true);
    expect(plan[0]?.columns.map((c) => c.blocks)).toEqual([[0], [1], [2]]);
  });
});
