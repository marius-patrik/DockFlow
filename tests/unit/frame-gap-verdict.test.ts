import { describe, expect, test } from 'bun:test';
import { frameGapVerdict } from '../../src/lib/perf/frame-gap-verdict';

describe('frameGapVerdict', () => {
  test('a client painting every frame passes', () => {
    expect(frameGapVerdict([16, 17, 16, 33, 16, 17], 100)).toBe('pass');
  });

  test('an occasional slow frame warns', () => {
    const gaps = [...Array.from({ length: 30 }, () => 16), 140];
    expect(frameGapVerdict(gaps, 100)).toBe('warn');
  });

  test('sustained lag past budget fails', () => {
    const gaps = [...Array.from({ length: 8 }, () => 16), 150, 160];
    expect(frameGapVerdict(gaps, 100)).toBe('fail');
  });

  test('one frozen beat past 4x budget fails', () => {
    const gaps = [...Array.from({ length: 60 }, () => 16), 450];
    expect(frameGapVerdict(gaps, 100)).toBe('fail');
  });

  test('an unobserved client fails instead of reading smooth', () => {
    expect(frameGapVerdict([], 100)).toBe('fail');
    expect(frameGapVerdict([Number.NaN], 100)).toBe('fail');
  });
});
