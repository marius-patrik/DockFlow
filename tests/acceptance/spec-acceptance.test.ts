/**
 * Frozen acceptance tests — spec-derived, hash-pinned in manifest.yaml.
 * Sources: docs/plans/context-bus.md (caps, sensitive exclusion),
 * scripts/perf-budget.ts contract (AGENTS.md performance rules).
 */
import { describe, expect, test } from 'bun:test';
import { PERF_BUDGET } from '../../scripts/perf-budget';
import {
  CONTEXT_ITEM_CAP_BYTES,
  CONTEXT_SEND_CAP_BYTES,
  capContextItem,
  capContextItems,
  contextBodyBytes,
  isSensitiveContextItem,
  makeContextItem,
} from '../../src/lib/context-bus-core';

const item = (body: string, path?: string) =>
  makeContextItem({
    kind: 'file',
    label: 'x',
    source: { panelId: 'files', targetType: 'file' },
    ref: path ? { path } : undefined,
    body,
  });

describe('context bus spec', () => {
  test('caps are 64KiB per item, 256KiB per send', () => {
    expect(CONTEXT_ITEM_CAP_BYTES).toBe(64 * 1024);
    expect(CONTEXT_SEND_CAP_BYTES).toBe(256 * 1024);
  });

  test('oversized item is truncated to cap with marker + metadata', () => {
    const capped = capContextItem(item('a'.repeat(200_000)));
    expect(contextBodyBytes(capped.body)).toBeLessThanOrEqual(CONTEXT_ITEM_CAP_BYTES);
    expect(capped.body).toContain('[truncated:');
    expect(capped.truncated?.originalBytes).toBe(200_000);
  });

  test('whole send fits the send cap', () => {
    const capped = capContextItems(Array.from({ length: 8 }, () => item('b'.repeat(60_000))));
    const total = capped.reduce((s, i) => s + contextBodyBytes(i.body), 0);
    expect(total).toBeLessThanOrEqual(CONTEXT_SEND_CAP_BYTES);
  });

  test('sensitive sources never become context', () => {
    expect(isSensitiveContextItem(item('x', '.env'))).toBe(true);
    expect(isSensitiveContextItem(item('x', 'config/.env.local'))).toBe(true);
    expect(isSensitiveContextItem(item('x', 'data/secrets.db'))).toBe(true);
    expect(isSensitiveContextItem(item('x', '.env.example'))).toBe(false);
    expect(isSensitiveContextItem(item('x', 'src/index.ts'))).toBe(false);
  });
});

describe('perf budget spec', () => {
  test('initial bundle ceilings do not silently grow', () => {
    expect(PERF_BUDGET.initialJsBytes).toBeLessThanOrEqual(2_600_000);
    expect(PERF_BUDGET.initialJsGzipBytes).toBeLessThanOrEqual(700_000);
    expect(PERF_BUDGET.initialCssBytes).toBeLessThanOrEqual(550_000);
  });

  test('latency budgets: lag first', () => {
    expect(PERF_BUDGET.latencyMs.paletteKeystroke).toBeLessThanOrEqual(50);
    expect(PERF_BUDGET.latencyMs.tabSwitch).toBeLessThanOrEqual(50);
    expect(PERF_BUDGET.latencyMs.panelOpen).toBeLessThanOrEqual(100);
  });
});
