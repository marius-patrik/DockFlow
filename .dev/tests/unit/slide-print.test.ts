import { describe, expect, test } from 'bun:test';
import {
  HANDOUT_PER_PAGE,
  handoutGrid,
  handoutPages,
  parseSlideRange,
  printJobOrder,
  resolvePrintSlides,
} from '../../../packages/client/src/lib/slide-print';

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
