import { describe, expect, test } from 'bun:test';
import { latencyMedian } from '../../src/lib/perf/latency-median';
import { latencyVerdict } from '../../src/lib/perf/latency-verdict';

describe('latencyMedian', () => {
  test('reports the middle finite sample', () => {
    expect(latencyMedian([90, 10, 50])).toBe(50);
    expect(latencyMedian([Number.NaN, 40, 60])).toBe(60);
  });
});

describe('latencyVerdict', () => {
  test('within budget passes, over budget warns, past 4x fails', () => {
    expect(latencyVerdict([30, 40, 45], 50)).toBe('pass');
    expect(latencyVerdict([60, 70, 80], 50)).toBe('warn');
    expect(latencyVerdict([250, 300, 350], 50)).toBe('fail');
  });
  test('a missing measurement target fails instead of reading fast', () => {
    expect(latencyVerdict([], 50)).toBe('fail');
    expect(latencyVerdict([Number.NaN, Number.NaN], 50)).toBe('fail');
  });
});
