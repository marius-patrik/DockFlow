import { describe, expect, test } from 'bun:test';
import { PAPER_SIZES } from '@dockflow/plugin-pcb/functions/library-files';
import { handoutGrid } from '../../../packages/client/src/lib/handout-grid';
import { handoutPages } from '../../../packages/client/src/lib/handout-pages';
import { parseSlideRange } from '../../../packages/client/src/lib/parse-slide-range';
import { printJobOrder } from '../../../packages/client/src/lib/print-job-order';
import { resolvePrintSlides } from '../../../packages/client/src/lib/resolve-print-slides';
import {
  fitSlideToPage,
  HANDOUT_PER_PAGE,
  printPageSetup,
} from '../../../plugins/slide/functions/slide-print';

describe('slide print range', () => {
  test('custom range parses spans, singles, order and duplicates', () => {
    expect(parseSlideRange('1,3,5-8', 10)).toEqual({ slides: [1, 3, 5, 6, 7, 8], errors: [] });
    expect(parseSlideRange(' 4 ; 2-3, 4 ', 10).slides).toEqual([4, 2, 3]);
    expect(parseSlideRange('2-2', 10).slides).toEqual([2]);
  });

  test('bad tokens are named, never silently dropped', () => {
    const parsed = parseSlideRange('0,11,8-5,abc', 10);
    expect(parsed.slides).toEqual([]);
    expect(parsed.errors).toEqual([
      'out-of-range:0',
      'out-of-range:11',
      'reversed-range:8-5',
      'invalid-token:abc',
    ]);
    expect(parseSlideRange('', 10).errors).toEqual(['empty-range']);
    expect(parseSlideRange('9-12', 10).errors).toEqual(['out-of-range:9-12']);
  });

  test('resolve covers all, current, selection and hidden slides', () => {
    const deck = { slideCount: 5, hidden: [2, 4] };
    expect(resolvePrintSlides({ kind: 'all' }, deck).slides).toEqual([1, 3, 5]);
    expect(resolvePrintSlides({ kind: 'all' }, { ...deck, includeHidden: true }).slides).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(resolvePrintSlides({ kind: 'current', current: 3 }, deck).slides).toEqual([3]);
    expect(resolvePrintSlides({ kind: 'current', current: 2 }, deck).slides).toEqual([]);
    expect(resolvePrintSlides({ kind: 'current', current: 9 }, deck).errors).toEqual([
      'out-of-range:9',
    ]);
    expect(resolvePrintSlides({ kind: 'selection', selection: [5, 1, 5] }, deck).slides).toEqual([
      1, 5,
    ]);
    expect(resolvePrintSlides({ kind: 'custom', custom: '1-3' }, deck).slides).toEqual([1, 3]);
    const invalid = resolvePrintSlides({ kind: 'custom', custom: '1,nope' }, deck);
    expect(invalid.slides).toEqual([]);
    expect(invalid.errors).toEqual(['invalid-token:nope']);
  });
});

describe('slide handouts', () => {
  test('grids match PowerPoint handout layouts, 3 carries note lines', () => {
    expect(HANDOUT_PER_PAGE).toEqual([1, 2, 3, 4, 6, 9]);
    expect(handoutGrid(3)).toEqual({ rows: 3, cols: 1, noteLines: true });
    expect(handoutGrid(6)).toEqual({ rows: 3, cols: 2, noteLines: false });
    for (const perPage of HANDOUT_PER_PAGE) {
      const grid = handoutGrid(perPage);
      expect(grid.rows * grid.cols).toBe(perPage);
    }
  });

  test('horizontal fills across rows, vertical fills down columns', () => {
    const slides = [1, 2, 3, 4, 5, 6, 7];
    const horizontal = handoutPages(slides, 6, 'horizontal');
    expect(horizontal).toHaveLength(2);
    expect(horizontal[0]).toContainEqual({ slide: 2, row: 0, col: 1 });
    expect(horizontal[0]).toContainEqual({ slide: 3, row: 1, col: 0 });
    expect(horizontal[1]).toEqual([{ slide: 7, row: 0, col: 0 }]);
    const vertical = handoutPages(slides, 6, 'vertical');
    expect(vertical[0]).toContainEqual({ slide: 2, row: 1, col: 0 });
    expect(vertical[0]).toContainEqual({ slide: 4, row: 0, col: 1 });
    expect(handoutPages([], 4)).toEqual([]);
    const cells = handoutPages(slides, 4).flat();
    expect(new Set(cells.map((cell) => `${cell.row},${cell.col}`)).size).toBeLessThanOrEqual(4);
    expect(cells.map((cell) => cell.slide).sort((a, b) => a - b)).toEqual(slides);
  });

  test('copy order collates whole documents or repeats pages', () => {
    expect(printJobOrder(3, 2, true)).toEqual([1, 2, 3, 1, 2, 3]);
    expect(printJobOrder(3, 2, false)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(printJobOrder(0, 2, true)).toEqual([]);
    expect(() => printJobOrder(3, 0, true)).toThrow('invalid-copies:0');
    expect(() => printJobOrder(-1, 1, true)).toThrow('invalid-page-count:-1');
  });
});

describe('slide print page setup', () => {
  const margins = { top: 0.5, right: 0.5, bottom: 0.5, left: 0.5 };

  test('paper sizes resolve with orientation and printable area', () => {
    expect(PAPER_SIZES).toEqual(['letter', 'legal', 'tabloid', 'a3', 'a4', 'a5']);
    const portrait = printPageSetup('letter', 'portrait', margins);
    expect(portrait.widthIn).toBe(8.5);
    expect(portrait.heightIn).toBe(11);
    expect(portrait.contentWidthIn).toBe(7.5);
    expect(portrait.contentHeightIn).toBe(10);
    const landscape = printPageSetup('a4', 'landscape', margins);
    expect(landscape.widthIn).toBe(11.69);
    expect(landscape.heightIn).toBe(8.27);
    expect(landscape.contentWidthIn).toBeCloseTo(10.69);
    expect(landscape.contentHeightIn).toBeCloseTo(7.27);
    for (const paper of PAPER_SIZES) {
      const setup = printPageSetup(paper, 'portrait', margins);
      expect(setup.heightIn).toBeGreaterThan(setup.widthIn);
    }
  });

  test('bad margins are named, never clamped silently', () => {
    expect(() => printPageSetup('letter', 'portrait', { ...margins, left: -0.1 })).toThrow(
      'invalid-margin:left:-0.1',
    );
    expect(() => printPageSetup('letter', 'portrait', { ...margins, top: Number.NaN })).toThrow(
      'invalid-margin:top:NaN',
    );
    expect(() =>
      printPageSetup('a5', 'portrait', { top: 0, right: 3, bottom: 0, left: 3 }),
    ).toThrow('margins-exceed-page:a5:portrait');
  });

  test('scale to fit touches the limiting axis and preserves aspect', () => {
    const page = printPageSetup('letter', 'landscape', margins);
    const fitted = fitSlideToPage({ widthIn: 13.333, heightIn: 7.5 }, page, {
      scaleToFit: true,
      frame: true,
    });
    expect(fitted.overflow).toBe(false);
    expect(fitted.widthIn).toBeCloseTo(page.contentWidthIn);
    expect(fitted.widthIn / fitted.heightIn).toBeCloseTo(13.333 / 7.5);
    expect(fitted.xIn).toBeCloseTo(margins.left);
    expect(fitted.yIn).toBeGreaterThan(margins.top);
    expect(fitted.frame).toEqual({
      xIn: fitted.xIn,
      yIn: fitted.yIn,
      widthIn: fitted.widthIn,
      heightIn: fitted.heightIn,
    });
    const small = fitSlideToPage({ widthIn: 5, heightIn: 2.5 }, page, { scaleToFit: true });
    expect(small.scale).toBeGreaterThan(1);
    expect(small.frame).toBeNull();
  });

  test('without scale to fit the slide prints at authored size, overflow named', () => {
    const page = printPageSetup('letter', 'portrait', margins);
    const placed = fitSlideToPage({ widthIn: 13.333, heightIn: 7.5 }, page);
    expect(placed.scale).toBe(1);
    expect(placed.widthIn).toBe(13.333);
    expect(placed.overflow).toBe(true);
    const fits = fitSlideToPage({ widthIn: 7.5, heightIn: 10 }, page);
    expect(fits.overflow).toBe(false);
    expect(fits.xIn).toBeCloseTo(margins.left);
    expect(fits.yIn).toBeCloseTo(margins.top);
    expect(() => fitSlideToPage({ widthIn: 0, heightIn: 7.5 }, page)).toThrow(
      'invalid-slide-width:0',
    );
    expect(() => fitSlideToPage({ widthIn: 10, heightIn: -1 }, page)).toThrow(
      'invalid-slide-height:-1',
    );
  });
});
