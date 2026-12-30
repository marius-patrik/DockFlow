import { describe, expect, test } from 'bun:test';
import { adjacentBrowseTarget } from '../../../packages/client/src/lib/document/adjacent-browse-target';
import { browseTargets } from '../../../packages/client/src/lib/document/browse-targets';
import { immersiveTransform } from '../../../packages/client/src/lib/document/immersive-transform';
import { navigationSearch } from '../../../packages/client/src/lib/document/navigation-search';
import { normalizeViewSettings } from '../../../packages/client/src/lib/document/normalize-view-settings';
import { outlineEntries } from '../../../packages/client/src/lib/document/outline-entries';
import { outlineLevelAfter } from '../../../packages/client/src/lib/document/outline-level-after';
import { outlineMoveTarget } from '../../../packages/client/src/lib/document/outline-move-target';
import { pageEstimates } from '../../../packages/client/src/lib/document/page-estimates';
import { partOfSpeech } from '../../../packages/client/src/lib/document/part-of-speech';
import { rulerTicks } from '../../../packages/client/src/lib/document/ruler-ticks';
import { statusStats } from '../../../packages/client/src/lib/document/status-stats';
import { syllableSplit } from '../../../packages/client/src/lib/document/syllable-split';
import { visibleOutline } from '../../../packages/client/src/lib/document/visible-outline';
import { zoomFitPercent } from '../../../packages/client/src/lib/document/zoom-fit-percent';

const doc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Intro' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Hello world again' }] },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Details' }] },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'noted', marks: [{ type: 'comment', attrs: { id: 'c1' } }] }],
    },
    { type: 'table', content: [] },
  ],
};

describe('document view', () => {
  test('settings normalisation repairs junk', () => {
    const s = normalizeViewSettings({
      mode: 'bogus',
      grid: { spacingCm: 99, snap: 'yes' },
      immersive: { lineFocus: 7, columnWidth: 'huge' },
      statusItems: ['page', 'page', 'nope'],
      readColumns: 3,
    });
    expect(s.mode).toBe('print');
    expect(s.grid.spacingCm).toBe(5);
    expect(s.grid.snap).toBe(false);
    expect(s.immersive.lineFocus).toBe(0);
    expect(s.immersive.columnWidth).toBe('moderate');
    expect(s.statusItems).toEqual(['page']);
    expect(s.readColumns).toBe(2);
  });

  test('zoom fit maths', () => {
    const base = { viewportWidth: 800, viewportHeight: 600, pageWidth: 800, pageHeight: 1200 };
    expect(zoomFitPercent({ ...base, mode: 'page-width' })).toBe(100);
    expect(zoomFitPercent({ ...base, mode: 'whole-page' })).toBe(50);
    expect(zoomFitPercent({ ...base, mode: 'text-width', textWidth: 400 })).toBe(200);
    expect(zoomFitPercent({ ...base, mode: 'many-pages', manyPages: 4 })).toBe(25);
    expect(zoomFitPercent({ ...base, mode: 'percent', percent: 9999 })).toBe(500);
  });

  test('ruler ticks labelled each cm', () => {
    const ticks = rulerTicks(2);
    expect(ticks).toHaveLength(5);
    expect(ticks.filter((t) => t.label).map((t) => t.label)).toEqual(['0', '1', '2']);
  });

  test('outline extraction, visibility, levels, move', () => {
    const entries = outlineEntries(doc);
    expect(entries.map((e) => e.level)).toEqual([1, 0, 2, 0, 0]);
    expect(visibleOutline(entries, 1).map((e) => e.index)).toEqual([0, 1, 3, 4]);
    expect(visibleOutline(entries, 9, new Set([0])).map((e) => e.index)).toEqual([0]);
    expect(outlineLevelAfter(1, -1)).toBe(1);
    expect(outlineLevelAfter(9, 1)).toBe(0);
    expect(outlineLevelAfter(0, -1)).toBe(9);
    expect(outlineMoveTarget(entries, 2, -1)).toEqual({ from: 2, to: 5, insertAt: 1 });
    expect(outlineMoveTarget(entries, 0, -1)).toBeNull();
  });

  test('navigation search folds diacritics, pages estimated', () => {
    const entries = outlineEntries({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Příliš' }] },
        { type: 'paragraph', content: [{ type: 'text', text: Array(600).fill('word').join(' ') }] },
      ],
    });
    expect(navigationSearch(entries, 'prilis').headings).toHaveLength(1);
    expect(pageEstimates(entries)).toHaveLength(2);
  });

  test('immersive syllables and parts of speech', () => {
    expect(syllableSplit('hello').join('')).toBe('hello');
    expect(partOfSpeech('the')).toBe('article');
    expect(partOfSpeech('quickly')).toBe('adverb');
    const out = immersiveTransform('the cat runs', {
      columnWidth: 'narrow',
      pageColour: 'sepia',
      lineFocus: 1,
      textSpacing: 'loose',
      syllables: true,
      partsOfSpeech: true,
      pictureDictionary: true,
      readAloud: false,
    });
    expect(out.columnWidthCh).toBe(40);
    expect(out.words[0]?.pos).toBe('article');
    expect(out.words[1]?.picture).toBe('cat');
  });

  test('status stats and browse targets', () => {
    const entries = outlineEntries(doc);
    const status = statusStats({ entries, selectionIndex: 2, trackChanges: true });
    expect(status.page).toBe(1);
    expect(status.words).toBeGreaterThan(0);
    expect(status.trackChanges).toBe(true);
    expect(browseTargets(doc, 'heading')).toEqual([0, 2]);
    expect(browseTargets(doc, 'comment')).toEqual([3]);
    expect(browseTargets(doc, 'table')).toEqual([4]);
    expect(adjacentBrowseTarget([0, 2], 0, 1)).toBe(2);
    expect(adjacentBrowseTarget([0, 2], 2, 1)).toBe(0);
    expect(adjacentBrowseTarget([], 0, 1)).toBeNull();
  });
});
