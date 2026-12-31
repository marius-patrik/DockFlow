import { describe, expect, test } from 'bun:test';

import { frameTraceStats } from '../../../packages/client/src/lib/perf/frame-trace-stats';
import { latencyMedian } from '../../../packages/client/src/lib/perf/latency-median';
import { sumLayoutShift } from '../../../packages/client/src/lib/perf/sum-layout-shift';
import { panelRenderVerdict } from '../../scripts/e2e-panels';
import { summariseLatencySamples } from '../../scripts/summarise-latency-samples';

/**
 * Performance/lag gates (PLAN row 9, issue #577): input latency is
 * measured and reported with no arbitrary budget, and the gate's job
 * is honesty — every planned sample observed, the panel actually
 * rendered, the frame trace actually recorded. These tests pin that
 * verdict logic; the headless scripts collect the live facts.
 */
describe('latency sample verdict (report only, no budget)', () => {
  test('all samples observed passes and reports the median', () => {
    expect(summariseLatencySamples([30, 10, 20])).toEqual({
      ok: true,
      medianMs: 20,
      observed: 3,
      total: 3,
    });
    // Slow is reported, never failed: there is no latency budget.
    expect(summariseLatencySamples([900, 1200, 800]).ok).toBe(true);
    expect(summariseLatencySamples([0]).ok).toBe(true);
  });

  test('one missing sample fails instead of shrinking the median', () => {
    const summary = summariseLatencySamples([12, Number.NaN, 14]);
    expect(summary.ok).toBe(false);
    expect(summary.observed).toBe(2);
    expect(summary.total).toBe(3);
    expect(summary.medianMs).toBe(14);
  });

  test('no samples, infinities and negative durations fail', () => {
    expect(summariseLatencySamples([])).toEqual({
      ok: false,
      medianMs: Number.NaN,
      observed: 0,
      total: 0,
    });
    expect(summariseLatencySamples([Number.POSITIVE_INFINITY]).ok).toBe(false);
    expect(summariseLatencySamples([-5]).ok).toBe(false);
  });

  test('median and layout-shift helpers report exact values', () => {
    expect(latencyMedian([5, 1, 9])).toBe(5);
    expect(latencyMedian([])).toBe(Number.NaN);
    expect(
      sumLayoutShift([
        { value: 0.1 },
        { value: 0.2, hadRecentInput: true },
        { value: 0.05, hadRecentInput: false },
      ]),
    ).toBeCloseTo(0.15);
  });

  test('frame trace summarises gaps and an empty trace is unobserved', () => {
    const stats = frameTraceStats([16, 17, 16, 50]);
    expect(stats.frames).toBe(4);
    expect(stats.maxMs).toBe(50);
    expect(stats.smoothShare).toBe(0.75);
    expect(frameTraceStats([]).frames).toBe(0);
    expect(frameTraceStats([Number.NaN, -1]).frames).toBe(0);
  });
});

describe('panel render verdict (headless panel assertion)', () => {
  const rendered = {
    hostVisible: true,
    tabSelected: true,
    loading: false,
    probeInHost: true,
    errorFallback: false,
    contentElements: 12,
  };

  test('a visible, selected, loaded host with probe and content passes', () => {
    expect(panelRenderVerdict(rendered)).toBe(true);
  });

  test('title in the shell alone never passes a near-blank host', () => {
    expect(panelRenderVerdict({ ...rendered, probeInHost: false, contentElements: 2 })).toBe(false);
    // Canvas-style panels carry no title text: substantial sized
    // content inside the selected, visible host is the render proof.
    expect(panelRenderVerdict({ ...rendered, probeInHost: false, contentElements: 40 })).toBe(true);
  });

  test('loading fallback, hidden host, unselected tab and blank host fail', () => {
    expect(panelRenderVerdict({ ...rendered, loading: true })).toBe(false);
    expect(panelRenderVerdict({ ...rendered, hostVisible: false })).toBe(false);
    expect(panelRenderVerdict({ ...rendered, tabSelected: false })).toBe(false);
    expect(panelRenderVerdict({ ...rendered, contentElements: 0 })).toBe(false);
    expect(panelRenderVerdict({ ...rendered, errorFallback: true })).toBe(false);
  });
});
