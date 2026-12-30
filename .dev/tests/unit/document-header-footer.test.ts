import { describe, expect, test } from 'bun:test';
import { applyFooterGallery } from '@/lib/document/apply-footer-gallery';
import { applyHeaderGallery } from '@/lib/document/apply-header-gallery';
import { applyPageNumberGallery } from '@/lib/document/apply-page-number-gallery';
import { displayedPageNumber } from '@/lib/document/displayed-page-number';
import { formatPageNumber } from '@/lib/document/format-page-number';
import { headerFooterConfig } from '@/lib/document/header-footer-config';
import { headerFooterTypst } from '@/lib/document/header-footer-typst';
import { normalizeHeaderFooter } from '@/lib/document/normalize-header-footer';
import { removeFooter } from '@/lib/document/remove-footer';
import { removeHeader } from '@/lib/document/remove-header';
import { removePageNumbers } from '@/lib/document/remove-page-numbers';
import { resolveHeaderFooter } from '@/lib/document/resolve-header-footer';
import { withHeaderFooter } from '@/lib/document/with-header-footer';
import { DEFAULT_PAGE_SETUP } from '@/lib/document-types';

const escapeTypstText = (text: string) => text.replace(/([#[\]*_])/g, '\\$1');

describe('normalizeHeaderFooter', () => {
  test('legacy strings derive centre zones and page numbers', () => {
    const config = normalizeHeaderFooter(null, {
      header: 'Report',
      footer: 'Draft',
      pageNumbers: false,
    });
    expect(config.header.center).toBe('Report');
    expect(config.footer.center).toBe('Draft');
    expect(config.pageNumber.enabled).toBe(false);
    expect(config.linkToPrevious).toBe(true);
  });

  test('junk enums fall back, startAt clamps, zones cap', () => {
    const config = normalizeHeaderFooter({
      header: { left: 'x'.repeat(900), center: 3, right: null },
      pageNumber: { position: 'sideways', format: 'binary', startAt: 0, alignment: 'middle' },
      differentFirstPage: 'yes',
    });
    expect(config.header.left).toHaveLength(500);
    expect(config.header.center).toBe('');
    expect(config.pageNumber.position).toBe('bottom');
    expect(config.pageNumber.format).toBe('decimal');
    expect(config.pageNumber.startAt).toBe(1);
    expect(config.pageNumber.alignment).toBe('center');
    expect(config.differentFirstPage).toBe(false);
  });

  test('withHeaderFooter syncs legacy summary fields', () => {
    const config = applyHeaderGallery(headerFooterConfig(DEFAULT_PAGE_SETUP), 'title-center');
    const setup = withHeaderFooter(DEFAULT_PAGE_SETUP, removePageNumbers(config));
    expect(setup.header).toBe('{title}');
    expect(setup.pageNumbers).toBe(false);
    expect(setup.headerFooter?.pageNumber.enabled).toBe(false);
  });
});

describe('galleries and removal', () => {
  test('header/footer/page-number galleries apply as data', () => {
    let config = headerFooterConfig(DEFAULT_PAGE_SETUP);
    config = applyHeaderGallery(config, 'title-date');
    config = applyFooterGallery(config, 'page-of-pages');
    config = applyPageNumberGallery(config, 'top-right');
    expect(config.header).toEqual({ left: '{title}', center: '', right: '{date}' });
    expect(config.footer.center).toBe('{page} / {pages}');
    expect(config.pageNumber.position).toBe('top');
    expect(config.pageNumber.alignment).toBe('right');
    expect(applyHeaderGallery(config, 'nope')).toBe(config);
  });

  test('remove clears every variant', () => {
    let config = normalizeHeaderFooter({
      header: { left: 'a', center: '', right: '' },
      footer: { left: 'b', center: '', right: '' },
      firstPage: { header: { left: 'c', center: '', right: '' }, footer: { left: 'd' } },
      evenPage: { header: { left: 'e' }, footer: { left: 'f' } },
    });
    config = removeFooter(removeHeader(config));
    expect(config.header.left).toBe('');
    expect(config.firstPage.header.left).toBe('');
    expect(config.evenPage.footer.left).toBe('');
  });
});

describe('formatPageNumber', () => {
  test('decimal, roman and letter formats', () => {
    expect(formatPageNumber(7, 'decimal')).toBe('7');
    expect(formatPageNumber(14, 'roman-lower')).toBe('xiv');
    expect(formatPageNumber(2026, 'roman-upper')).toBe('MMXXVI');
    expect(formatPageNumber(27, 'letter-upper')).toBe('AA');
    expect(formatPageNumber(28, 'letter-lower')).toBe('ab');
    expect(formatPageNumber(3, 'decimal', { number: 2, separator: '-' })).toBe('2-3');
  });
});

describe('resolveHeaderFooter', () => {
  const base = normalizeHeaderFooter({
    header: { left: '{title}', center: '', right: '{chapter}' },
    footer: { left: '', center: '', right: '' },
    differentFirstPage: true,
    firstPage: { header: { center: 'Cover' }, footer: {} },
    differentOddEven: true,
    evenPage: { header: { right: '{title}' }, footer: { center: '{page} / {pages}' } },
    pageNumber: { enabled: true, position: 'bottom', alignment: 'center', startAt: 5 },
  });

  test('first page variant wins on page 1, startAt offsets numbering', () => {
    const resolved = resolveHeaderFooter(base, { page: 1, totalPages: 4, title: 'Report' });
    expect(resolved.variant).toBe('first');
    expect(resolved.header.center).toBe('Cover');
    expect(resolved.footer.center).toBe(''); // first-page variant: no automatic number
    expect(displayedPageNumber(base, 3)).toBe(7);
  });

  test('even variant and tokens resolve with total pages', () => {
    const resolved = resolveHeaderFooter(base, {
      page: 2,
      totalPages: 4,
      title: 'Report',
      chapterTitle: 'Intro',
    });
    expect(resolved.variant).toBe('even');
    expect(resolved.header.right).toBe('Report');
    // {page} token already present: no doubled automatic number.
    expect(resolved.footer.center).toBe('6 / 8');
  });

  test('primary variant, chapter prefix and margin numbers', () => {
    const config = {
      ...base,
      differentFirstPage: false,
      differentOddEven: false,
      pageNumber: {
        ...base.pageNumber,
        position: 'margin-right' as const,
        chapter: true,
        startAt: null,
      },
    };
    const resolved = resolveHeaderFooter(config, {
      page: 3,
      title: 'Report',
      chapterTitle: 'Methods',
      chapterNumber: 2,
    });
    expect(resolved.variant).toBe('primary');
    expect(resolved.header.left).toBe('Report');
    expect(resolved.header.right).toBe('Methods');
    expect(resolved.marginSide).toBe('right');
    expect(resolved.marginPageNumber).toBe('2-3');
  });

  test('disabled page numbers leave zones untouched', () => {
    const resolved = resolveHeaderFooter(removePageNumbers(base), { page: 3, title: 'R' });
    expect(resolved.footer.center).toBe('');
    expect(resolved.marginPageNumber).toBe('');
  });
});

describe('headerFooterTypst', () => {
  test('zones, counters, variants and startAt emit Typst', () => {
    const config = normalizeHeaderFooter({
      header: { left: 'A # B', center: '{title}', right: '{page}' },
      footer: { center: '{page} / {pages}' },
      differentFirstPage: true,
      differentOddEven: true,
      pageNumber: { format: 'roman-lower', startAt: 3, position: 'bottom' },
    });
    const { clauses, counterStart } = headerFooterTypst(config, escapeTypstText);
    expect(clauses).toContain('header: context { if here().page() == 1');
    expect(clauses).toContain('calc.even(here().page())');
    expect(clauses).toContain('A \\# B');
    expect(clauses).toContain('#counter(page).display("i")');
    expect(clauses).toContain('#numbering("i", counter(page).final().first())');
    expect(clauses.match(/\{\w+\}/g) ?? []).toEqual([]);
    expect(counterStart).toBe('#counter(page).update(3)');
  });

  test('chapter prefix and margin position fold into the header grid', () => {
    const config = normalizeHeaderFooter({
      pageNumber: { position: 'margin-left', chapter: true, chapterSeparator: '.' },
    });
    const { clauses, counterStart } = headerFooterTypst(config, escapeTypstText);
    expect(clauses).toContain('#counter(heading).display("1").#counter(page).display("1")');
    expect(counterStart).toBe('');
  });
});
