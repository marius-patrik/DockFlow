import { describe, expect, test } from 'bun:test';
import { evaluateLoad } from '../../scripts/evaluate-load';
import type { LoadSample } from '../../scripts/load-aware';
import { parseLoadThresholds } from '../../scripts/parse-load-thresholds';
import { parseMemAvailableBytes } from '../../scripts/parse-mem-available-bytes';
import { waitForLoad } from '../../scripts/wait-for-load';

const LOAD_GATE = 'DOCKFLOW_LOAD_GATE';
const LOAD_MAX_LOAD1_PER_CPU = 'DOCKFLOW_LOAD_MAX_LOAD1_PER_CPU';
const LOAD_MAX_LOAD1 = 'DOCKFLOW_LOAD_MAX_LOAD1';
const LOAD_MIN_AVAILABLE_MEM_PCT = 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_PCT';
const LOAD_MIN_AVAILABLE_MEM_MB = 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_MB';
const LOAD_POLL_MS = 'DOCKFLOW_LOAD_POLL_MS';

const GB = 1024 * 1024 * 1024;
const sample = (over: Partial<LoadSample> = {}): LoadSample => ({
  load1: 2,
  load5: 2,
  load15: 2,
  cpuCount: 4,
  totalMemBytes: 8 * GB,
  availableMemBytes: 4 * GB,
  ...over,
});

describe('parseLoadThresholds', () => {
  test('defaults: 1.5 load/cpu, 10% available memory, enabled', () => {
    const t = parseLoadThresholds({});
    expect(t).toEqual({
      enabled: true,
      maxLoad1PerCpu: 1.5,
      maxLoad1: null,
      minAvailableMemPct: 10,
      minAvailableMemBytes: 0,
      pollMs: 5000,
    });
  });

  test('env overrides every threshold', () => {
    const t = parseLoadThresholds({
      [LOAD_GATE]: '0',
      [LOAD_MAX_LOAD1_PER_CPU]: '0.5',
      [LOAD_MAX_LOAD1]: '3',
      [LOAD_MIN_AVAILABLE_MEM_PCT]: '25',
      [LOAD_MIN_AVAILABLE_MEM_MB]: '2048',
      [LOAD_POLL_MS]: '250',
    });
    expect(t.enabled).toBe(false);
    expect(t.maxLoad1PerCpu).toBe(0.5);
    expect(t.maxLoad1).toBe(3);
    expect(t.minAvailableMemPct).toBe(25);
    expect(t.minAvailableMemBytes).toBe(2048 * 1024 * 1024);
    expect(t.pollMs).toBe(250);
  });

  test('invalid env values fail closed with the variable named', () => {
    expect(() => parseLoadThresholds({ [LOAD_MAX_LOAD1]: 'lots' })).toThrow(
      'DOCKFLOW_LOAD_MAX_LOAD1',
    );
    expect(() => parseLoadThresholds({ [LOAD_MIN_AVAILABLE_MEM_PCT]: '-5' })).toThrow(
      'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_PCT',
    );
  });
});

describe('evaluateLoad', () => {
  test('quiet machine passes; boundary values pass', () => {
    const t = parseLoadThresholds({});
    expect(evaluateLoad(sample(), t).ok).toBe(true);
    // load1 exactly at 1.5/cpu ceiling, memory exactly at 10% floor.
    expect(evaluateLoad(sample({ load1: 6, availableMemBytes: 0.8 * GB }), t).ok).toBe(true);
  });

  test('overloaded CPU fails with the numbers named', () => {
    const result = evaluateLoad(sample({ load1: 32 }), parseLoadThresholds({}));
    expect(result.ok).toBe(false);
    expect(result.maxLoad1).toBe(6);
    expect(result.reasons.join(' ')).toContain('load1 32.00 > ceiling 6.00');
  });

  test('low available memory fails on pct and on MB floor', () => {
    const t = parseLoadThresholds({ [LOAD_MIN_AVAILABLE_MEM_MB]: '2048' });
    const result = evaluateLoad(sample({ availableMemBytes: 0.5 * GB }), t);
    expect(result.ok).toBe(false);
    expect(result.reasons).toHaveLength(2);
  });

  test('absolute load ceiling wins over per-CPU', () => {
    const t = parseLoadThresholds({
      [LOAD_MAX_LOAD1_PER_CPU]: '100',
      [LOAD_MAX_LOAD1]: '3',
    });
    expect(evaluateLoad(sample({ load1: 4 }), t).ok).toBe(false);
    expect(evaluateLoad(sample({ load1: 3 }), t).ok).toBe(true);
  });

  test('disabled gate always passes and says so', () => {
    const t = parseLoadThresholds({ [LOAD_GATE]: 'off' });
    const result = evaluateLoad(sample({ load1: 999, availableMemBytes: 0 }), t);
    expect(result.ok).toBe(true);
    expect(result.reasons.join(' ')).toContain('disabled');
  });
});

describe('parseMemAvailableBytes', () => {
  test('reads MemAvailable, ignores MemFree', () => {
    const meminfo =
      'MemTotal:        8192000 kB\nMemFree:          139000 kB\nMemAvailable:    1370000 kB\n';
    expect(parseMemAvailableBytes(meminfo)).toBe(1370000 * 1024);
    expect(parseMemAvailableBytes('MemTotal: 1 kB\n')).toBeNull();
  });
});

describe('waitForLoad', () => {
  test('returns immediately when already quiet', async () => {
    const result = await waitForLoad({
      timeoutMs: 1000,
      thresholds: parseLoadThresholds({}),
      sample: () => sample(),
      sleep: async () => {
        throw new Error('must not sleep');
      },
    });
    expect(result.ok).toBe(true);
    expect(result.waitedMs).toBeLessThan(1000);
  });

  test('polls until load drops, announcing once', async () => {
    let calls = 0;
    let clock = 0;
    let announced = 0;
    const result = await waitForLoad({
      timeoutMs: 10_000,
      thresholds: parseLoadThresholds({ [LOAD_POLL_MS]: '100' }),
      sample: () => sample({ load1: ++calls < 3 ? 32 : 1 }),
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
      onWait: () => announced++,
    });
    expect(result.ok).toBe(true);
    expect(calls).toBe(3);
    expect(announced).toBe(1);
  });

  test('times out overloaded instead of running anyway', async () => {
    let clock = 0;
    const result = await waitForLoad({
      timeoutMs: 250,
      thresholds: parseLoadThresholds({ [LOAD_POLL_MS]: '100' }),
      sample: () => sample({ load1: 32 }),
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
    });
    expect(result.ok).toBe(false);
    expect(result.waitedMs).toBe(250);
    expect(result.evaluation.reasons.join(' ')).toContain('load1');
  });
});
