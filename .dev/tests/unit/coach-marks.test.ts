import { describe, expect, test } from 'bun:test';
import { COACH_MARKS } from '../../../packages/client/src/lib/coach-marks/coach-mark-registry';
import { markCoachMarkSeen } from '../../../packages/client/src/lib/coach-marks/mark-coach-mark-seen';
import { nextCoachMark } from '../../../packages/client/src/lib/coach-marks/next-coach-mark';
import { parseSeenCoachMarks } from '../../../packages/client/src/lib/coach-marks/parse-seen-coach-marks';
import { placeCoachMark } from '../../../packages/client/src/lib/coach-marks/place-coach-mark';

describe('coach marks', () => {
  test('registry covers omnibar, toolbar, pinned, context menus in order', () => {
    expect(COACH_MARKS.map((mark) => mark.id)).toEqual([
      'omnibar',
      'global-toolbar',
      'pinned-placement',
      'context-menus',
    ]);
    expect(COACH_MARKS.at(-1)?.anchorElementId).toBeNull();
  });

  test('parse drops junk and unknown ids, canonical order', () => {
    expect(parseSeenCoachMarks(null)).toEqual([]);
    expect(parseSeenCoachMarks('not json')).toEqual([]);
    expect(parseSeenCoachMarks('{"a":1}')).toEqual([]);
    expect(parseSeenCoachMarks('["pinned-placement",42,"nope","omnibar"]')).toEqual([
      'omnibar',
      'pinned-placement',
    ]);
  });

  test('mark seen is deduped and canonical', () => {
    expect(markCoachMarkSeen(['pinned-placement'], 'omnibar', 'omnibar')).toEqual([
      'omnibar',
      'pinned-placement',
    ]);
    expect(
      markCoachMarkSeen([], 'context-menus', 'omnibar', 'global-toolbar', 'pinned-placement'),
    ).toHaveLength(4);
  });

  test('next skips seen and unavailable anchors without consuming them', () => {
    const all = new Set(['omnibar', 'toolbar-actions', 'pinned-list']);
    expect(nextCoachMark([], all)?.id).toBe('omnibar');
    expect(nextCoachMark(['omnibar'], all)?.id).toBe('global-toolbar');
    // Toolbar hidden by the profile: pinned shows, toolbar stays unseen.
    expect(nextCoachMark(['omnibar'], new Set(['pinned-list']))?.id).toBe('pinned-placement');
    // Nothing anchored available: the centred context-menu mark shows.
    expect(nextCoachMark([], new Set())?.id).toBe('context-menus');
    expect(
      nextCoachMark(['omnibar', 'global-toolbar', 'pinned-placement', 'context-menus'], all),
    ).toBeNull();
  });

  test('suppressed on first-run/setup surface, waits unseen', () => {
    const all = new Set(['omnibar', 'toolbar-actions', 'pinned-list']);
    expect(nextCoachMark([], all, { suppressed: true })).toBeNull();
    expect(nextCoachMark([], all, { suppressed: false })?.id).toBe('omnibar');
  });

  test('placement below, above, centre, clamped to viewport', () => {
    const card = { width: 320, height: 160 };
    const viewport = { width: 1280, height: 800 };
    const below = placeCoachMark({
      anchor: { left: 400, top: 8, width: 480, height: 36 },
      card,
      viewport,
    });
    expect(below.side).toBe('below');
    expect(below.top).toBe(56);
    expect(below.left).toBe(480);
    const above = placeCoachMark({
      anchor: { left: 8, top: 760, width: 200, height: 32 },
      card,
      viewport,
    });
    expect(above.side).toBe('above');
    expect(above.left).toBe(12);
    expect(above.top).toBe(588);
    const centre = placeCoachMark({ anchor: null, card, viewport });
    expect(centre).toEqual({ left: 480, top: 320, side: 'centre' });
    const tiny = placeCoachMark({
      anchor: { left: 0, top: 0, width: 40, height: 40 },
      card,
      viewport: { width: 300, height: 200 },
    });
    expect(tiny.left).toBe(12);
    expect(tiny.top).toBeGreaterThanOrEqual(12);
  });
});
