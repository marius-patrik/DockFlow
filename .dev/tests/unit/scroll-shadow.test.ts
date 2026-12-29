import { describe, expect, test } from 'bun:test';
import { resolveScrollShadow } from '../../../packages/client/src/lib/scroll/resolve-scroll-shadow';

describe('scroll shadows indicate more content (UX §6, row 41)', () => {
  test('at the top only the bottom shadow shows', () => {
    expect(resolveScrollShadow({ scrollTop: 0, clientHeight: 200, scrollHeight: 600 })).toEqual({
      top: false,
      bottom: true,
    });
  });

  test('mid-scroll both shadows show', () => {
    expect(resolveScrollShadow({ scrollTop: 200, clientHeight: 200, scrollHeight: 600 })).toEqual({
      top: true,
      bottom: true,
    });
  });

  test('at the bottom only the top shadow shows', () => {
    expect(resolveScrollShadow({ scrollTop: 400, clientHeight: 200, scrollHeight: 600 })).toEqual({
      top: true,
      bottom: false,
    });
  });

  test('content that fits shows no shadow', () => {
    expect(resolveScrollShadow({ scrollTop: 0, clientHeight: 200, scrollHeight: 200 })).toEqual({
      top: false,
      bottom: false,
    });
  });

  test('sub-pixel positions at an edge count as at the edge', () => {
    expect(resolveScrollShadow({ scrollTop: 399.6, clientHeight: 200, scrollHeight: 600 })).toEqual(
      { top: true, bottom: false },
    );
    expect(resolveScrollShadow({ scrollTop: 0.4, clientHeight: 200, scrollHeight: 600 })).toEqual({
      top: false,
      bottom: true,
    });
  });
});
