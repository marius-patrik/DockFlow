import { describe, expect, test } from 'bun:test';
import { markSurfaceIntroSeen } from '../../../packages/client/src/lib/surface-intro/mark-surface-intro-seen';
import { parseSeenSurfaceIntros } from '../../../packages/client/src/lib/surface-intro/parse-seen-surface-intros';

describe('surface intro seen state', () => {
  test('parses known ids in canonical order, deduped', () => {
    expect(parseSeenSurfaceIntros('["context-menu","shell-layout","context-menu"]')).toEqual([
      'shell-layout',
      'context-menu',
    ]);
  });

  test('junk yields an empty list instead of throwing', () => {
    expect(parseSeenSurfaceIntros(null)).toEqual([]);
    expect(parseSeenSurfaceIntros(undefined)).toEqual([]);
    expect(parseSeenSurfaceIntros('')).toEqual([]);
    expect(parseSeenSurfaceIntros('not json')).toEqual([]);
    expect(parseSeenSurfaceIntros('{"shell-layout":true}')).toEqual([]);
    expect(parseSeenSurfaceIntros('[42,null]')).toEqual([]);
  });

  test('unknown ids are dropped, known ones kept', () => {
    expect(parseSeenSurfaceIntros('["nope","theme-stack"]')).toEqual(['theme-stack']);
  });

  test('marking seen is immutable, deduped and canonical', () => {
    const seen = ['context-menu'] as const;
    const next = markSurfaceIntroSeen(seen, 'shell-layout');
    expect(next).toEqual(['shell-layout', 'context-menu']);
    expect(seen).toEqual(['context-menu']);
    expect(markSurfaceIntroSeen(next, 'shell-layout')).toEqual(next);
  });

  test('dismissing one surface never hides another', () => {
    const seen = markSurfaceIntroSeen([], 'theme-stack');
    expect(seen.includes('shell-layout')).toBe(false);
    expect(seen.includes('context-menu')).toBe(false);
  });
});
