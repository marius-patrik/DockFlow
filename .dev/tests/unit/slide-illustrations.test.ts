import { describe, expect, test } from 'bun:test';
import {
  actionVerdict,
  CHART_TYPES,
  chartToGrid,
  gridToChart,
  histogramBins,
  makeGalleryChartShape,
  makeIconShape,
  makeSmartArtShape,
  makeZoomShape,
  normaliseLink,
  quartiles,
  resolveLink,
  SMARTART_LAYOUTS,
  searchIcons,
  smartArtNodes,
  waterfallSteps,
} from '../../../plugins/slide/functions/slide-illustrations';
import {
  blankDeck,
  makeSlideShape,
  slideDeckSchema,
} from '../../../plugins/slide/functions/slide-model';

describe('slide illustrations + links (slice 12)', () => {
  test('icon catalogue search folds diacritics and filters category', () => {
    expect(searchIcons('graf').length).toBe(0);
    expect(searchIcons('chart')[0]?.id).toBe('chart');
    expect(searchIcons('', 'nature').every((i) => i.category === 'nature')).toBe(true);
    const deck = blankDeck();
    const shape = makeIconShape('target', deck, '#dc2626');
    expect(shape?.kind).toBe('icon');
    expect(shape?.iconColor).toBe('#dc2626');
    expect(makeIconShape('nope', deck)).toBeNull();
  });

  test('SmartArt gallery covers all eight categories with node geometry', () => {
    const categories = new Set(SMARTART_LAYOUTS.map((l) => l.category));
    expect(categories.size).toBe(8);
    for (const layout of SMARTART_LAYOUTS) {
      const nodes = smartArtNodes(layout.id, layout.defaultItems);
      expect(nodes.length).toBe(layout.defaultItems.length);
      for (const node of nodes) {
        expect(node.x).toBeGreaterThanOrEqual(-0.01);
        expect(node.x + node.w).toBeLessThanOrEqual(1.01);
        expect(node.y + node.h).toBeLessThanOrEqual(1.01);
      }
    }
    expect(makeSmartArtShape('basic-cycle', blankDeck())?.smartArtItems).toContain('Plan');
  });

  test('chart gallery + data grid round-trip + maths', () => {
    expect(CHART_TYPES.length).toBe(18);
    expect(CHART_TYPES.filter((c) => !c.renders).map((c) => c.id)).toEqual([
      'stock',
      'surface',
      'map',
    ]);
    const shape = makeGalleryChartShape('waterfall', blankDeck());
    if (!shape.chart) throw new Error('chart missing');
    const grid = chartToGrid(shape.chart);
    grid[1]![1] = '9,5';
    const chart = gridToChart(grid, shape.chart);
    expect(chart.series[0]!.values[0]).toBe(9.5);
    expect(chart.categories[0]).toBe('Q1');
    expect(histogramBins([1, 2, 3, 4, 10], 2).map((b) => b.count)).toEqual([4, 1]);
    expect(waterfallSteps([10, -3, 5]).map((s) => s.end)).toEqual([10, 7, 12]);
    expect(quartiles([1, 2, 3, 4, 5]).median).toBe(3);
  });

  test('link normalisation rejects unsafe schemes', () => {
    expect(normaliseLink('web', 'example.com').href).toBe('https://example.com');
    expect(normaliseLink('web', 'javascript:alert(1)').ok).toBe(false);
    expect(normaliseLink('email', 'a@b.cz').href).toBe('mailto:a@b.cz');
    expect(normaliseLink('email', 'nope').ok).toBe(false);
  });

  test('link resolution: slide, bookmark, custom show, zoom, summary', () => {
    const deck = slideDeckSchema.parse({
      title: 'Links',
      customShows: [{ name: 'Short', slideIds: [] }],
      slides: [
        { id: 'a', bookmark: 'start', section: 'Intro', shapes: [] },
        { id: 'b', section: 'Body', shapes: [] },
        { id: 'c', section: 'Body', shapes: [] },
      ],
    });
    deck.customShows[0]!.slideIds = ['b', 'c'];
    const link = (linkKind: string, linkTarget: string) =>
      makeSlideShape({
        kind: 'rect',
        linkKind: linkKind as never,
        linkTarget,
      });
    expect(resolveLink(deck, link('slide', 'c'))).toEqual({ action: 'slide', slideIndex: 2 });
    expect(resolveLink(deck, link('bookmark', 'START'))).toEqual({
      action: 'slide',
      slideIndex: 0,
    });
    expect(resolveLink(deck, link('customShow', 'short'))).toEqual({
      action: 'customShow',
      name: 'Short',
      slideIndexes: [1, 2],
    });
    expect(resolveLink(deck, link('zoomSection', 'Body'), 0)).toEqual({
      action: 'slide',
      slideIndex: 1,
      returnTo: 0,
    });
    expect(resolveLink(deck, link('zoomSummary', ''))).toEqual({
      action: 'customShow',
      name: 'Summary Zoom',
      slideIndexes: [0, 1],
    });
    expect(resolveLink(deck, link('slide', 'gone')).action).toBe('none');
    const zoom = makeZoomShape('zoomSlide', 'b', 'Zoom', deck);
    expect(resolveLink(deck, zoom, 0)).toEqual({ action: 'slide', slideIndex: 1, returnTo: 0 });
  });

  test('action settings recorded, never executed', () => {
    const shape = makeSlideShape({
      kind: 'rect',
      actionOn: 'click',
      actionKind: 'runMacro',
      actionTarget: 'Evil',
    });
    const verdict = actionVerdict(shape);
    expect(verdict.recorded).toBe(true);
    expect(verdict.executed).toBe(false);
  });

  test('old decks parse with link/icon defaults', () => {
    const deck = slideDeckSchema.parse({
      title: 'Old',
      slides: [{ id: 's1', shapes: [{ id: 'x', kind: 'rect', x: 1, y: 1, w: 2, h: 1 }] }],
    });
    expect(deck.slides[0]!.shapes[0]!.linkKind).toBe('none');
    expect(deck.customShows).toEqual([]);
    expect(deck.slides[0]!.bookmark).toBe('');
  });
});
