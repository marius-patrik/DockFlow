import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readScopedMirror } from '../../../packages/client/src/lib/account-mirror/read-scoped-mirror';
import {
  COACH_MARK_IDS,
  COACH_MARK_STORAGE_KEY,
  COACH_MARKS,
} from '../../../packages/client/src/lib/coach-marks/coach-mark-registry';
import { markCoachMarkSeen } from '../../../packages/client/src/lib/coach-marks/mark-coach-mark-seen';
import { nextCoachMark } from '../../../packages/client/src/lib/coach-marks/next-coach-mark';
import { parseSeenCoachMarks } from '../../../packages/client/src/lib/coach-marks/parse-seen-coach-marks';
import { placeCoachMark } from '../../../packages/client/src/lib/coach-marks/place-coach-mark';
import { setCurrentAccount } from '../../../packages/client/src/lib/set-current-account';
import { coachMarkSeedEntries } from '../../scripts/coach-mark-seed-entries';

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

/**
 * Seen-state across sign-in: CoachMarks remounts per account
 * (App.tsx key) and re-reads through readScopedMirror, so state
 * seeded/dismissed anonymously or under the pre-scoping bare key
 * is adopted by the first signed-in account and the tour stays
 * dismissed on later sessions instead of re-showing every load.
 */
describe('coach mark seen-state adoption', () => {
  const store = new Map<string, string>();
  const globalRef = globalThis as Record<string, unknown>;
  let previous: unknown;
  const allAnchors = new Set(['omnibar', 'toolbar-actions', 'pinned-list']);
  // The exact read CoachMarks' useState initializer performs.
  const readSeen = () => parseSeenCoachMarks(readScopedMirror(COACH_MARK_STORAGE_KEY));

  beforeEach(() => {
    store.clear();
    previous = globalRef.localStorage;
    globalRef.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    };
    setCurrentAccount(null);
  });

  afterEach(() => {
    globalRef.localStorage = previous;
    setCurrentAccount(null);
  });

  test('headless seed reads as fully seen signed-out and after sign-in', () => {
    for (const [key, value] of coachMarkSeedEntries()) store.set(key, value);
    expect(readSeen()).toEqual(COACH_MARK_IDS);
    expect(nextCoachMark(readSeen(), allAnchors)).toBeNull();
    setCurrentAccount('alice');
    expect(readSeen()).toEqual(COACH_MARK_IDS);
    expect(nextCoachMark(readSeen(), allAnchors)).toBeNull();
    // Adopted into the account key, so the next session reads it back.
    expect(store.get(`${COACH_MARK_STORAGE_KEY}:alice`)).toBe(JSON.stringify(COACH_MARK_IDS));
    setCurrentAccount(null);
    setCurrentAccount('alice');
    expect(readSeen()).toEqual(COACH_MARK_IDS);
  });

  test('pre-scoping bare-key dismissal is adopted on first sign-in', () => {
    store.set(COACH_MARK_STORAGE_KEY, JSON.stringify(COACH_MARK_IDS));
    setCurrentAccount('alice');
    expect(readSeen()).toEqual(COACH_MARK_IDS);
    expect(nextCoachMark(readSeen(), allAnchors)).toBeNull();
    expect(store.get(`${COACH_MARK_STORAGE_KEY}:alice`)).toBe(JSON.stringify(COACH_MARK_IDS));
  });

  test('partial anonymous dismissal carries across sign-in', () => {
    store.set(`${COACH_MARK_STORAGE_KEY}:anonymous`, JSON.stringify(['omnibar']));
    expect(readSeen()).toEqual(['omnibar']);
    setCurrentAccount('alice');
    expect(readSeen()).toEqual(['omnibar']);
    expect(nextCoachMark(readSeen(), allAnchors)?.id).toBe('global-toolbar');
  });
});
