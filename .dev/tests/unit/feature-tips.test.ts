import { describe, expect, test } from 'bun:test';
import { dismissFeatureTip } from '../../../packages/client/src/lib/feature-tips/dismiss-feature-tip';
import {
  EMPTY_FEATURE_TIP_STATE,
  FEATURE_TIPS,
} from '../../../packages/client/src/lib/feature-tips/feature-tip';
import { markFeatureTipShown } from '../../../packages/client/src/lib/feature-tips/mark-feature-tip-shown';
import { optOutFeatureTips } from '../../../packages/client/src/lib/feature-tips/opt-out-feature-tips';
import { parseFeatureTipState } from '../../../packages/client/src/lib/feature-tips/parse-feature-tip-state';
import { pickFeatureTip } from '../../../packages/client/src/lib/feature-tips/pick-feature-tip';

describe('feature tip rotation', () => {
  test('first pick is the first tip, stable all day', () => {
    const first = pickFeatureTip(EMPTY_FEATURE_TIP_STATE, '2026-12-28');
    expect(first?.id).toBe(FEATURE_TIPS[0]?.id);
    const shown = markFeatureTipShown(EMPTY_FEATURE_TIP_STATE, first?.id ?? '', '2026-12-28');
    expect(pickFeatureTip(shown, '2026-12-28')?.id).toBe(first?.id);
  });

  test('next day advances, wrapping past the end', () => {
    const last = FEATURE_TIPS.at(-1);
    const state = {
      ...EMPTY_FEATURE_TIP_STATE,
      lastShownDay: '2026-12-28',
      lastShownId: last?.id ?? null,
    };
    expect(pickFeatureTip(state, '2026-12-29')?.id).toBe(FEATURE_TIPS[0]?.id);
    const second = pickFeatureTip(
      { ...state, lastShownId: FEATURE_TIPS[0]?.id ?? null },
      '2026-12-29',
    );
    expect(second?.id).toBe(FEATURE_TIPS[1]?.id);
  });

  test('dismissed today stays gone today and never returns', () => {
    const shown = markFeatureTipShown(
      EMPTY_FEATURE_TIP_STATE,
      FEATURE_TIPS[0]?.id ?? '',
      '2026-12-28',
    );
    const dismissed = dismissFeatureTip(shown, FEATURE_TIPS[0]?.id ?? '');
    expect(pickFeatureTip(dismissed, '2026-12-28')).toBeNull();
    expect(pickFeatureTip(dismissed, '2026-12-29')?.id).toBe(FEATURE_TIPS[1]?.id);
    // Even after a full rotation the dismissed tip is skipped.
    const wrapped = {
      ...dismissed,
      lastShownDay: '2027-01-05',
      lastShownId: FEATURE_TIPS.at(-1)?.id ?? null,
    };
    expect(pickFeatureTip(wrapped, '2027-01-06')?.id).toBe(FEATURE_TIPS[1]?.id);
  });

  test('all dismissed or opted out yields null', () => {
    const all = { ...EMPTY_FEATURE_TIP_STATE, dismissed: FEATURE_TIPS.map((tip) => tip.id) };
    expect(pickFeatureTip(all, '2026-12-28')).toBeNull();
    expect(pickFeatureTip(optOutFeatureTips(EMPTY_FEATURE_TIP_STATE), '2026-12-28')).toBeNull();
  });

  test('junk state parses to defaults, unknown ids dropped', () => {
    expect(parseFeatureTipState(null)).toEqual(EMPTY_FEATURE_TIP_STATE);
    expect(parseFeatureTipState('not json')).toEqual(EMPTY_FEATURE_TIP_STATE);
    const parsed = parseFeatureTipState(
      JSON.stringify({
        dismissed: [FEATURE_TIPS[0]?.id, 'nope', 42, FEATURE_TIPS[0]?.id],
        lastShownDay: 'yesterday',
        lastShownId: 'nope',
        optedOut: 'yes',
      }),
    );
    expect(parsed.dismissed).toEqual([FEATURE_TIPS[0]!.id]);
    expect(parsed.lastShownDay).toBeNull();
    expect(parsed.lastShownId).toBeNull();
    expect(parsed.optedOut).toBe(false);
  });

  test('every tip has a destination', () => {
    for (const tip of FEATURE_TIPS) {
      expect(tip.id.length).toBeGreaterThan(0);
      if (tip.destination.kind === 'panel')
        expect(tip.destination.panelId.length).toBeGreaterThan(0);
      if (tip.destination.kind === 'command') expect(tip.destination.commandId).toContain('.');
    }
    expect(new Set(FEATURE_TIPS.map((tip) => tip.id)).size).toBe(FEATURE_TIPS.length);
  });
});
