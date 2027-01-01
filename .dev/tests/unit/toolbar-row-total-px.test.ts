import { describe, expect, test } from 'bun:test';
import { toolbarRowTotalPx } from '../../../packages/client/src/lib/toolbar-row-total-px';

describe('toolbarRowTotalPx', () => {
  test('reserved space, fractional widths and gaps sum to the row total', () => {
    // 136 reserved + (63.4 + 58.2 + 71.6 + 49.2) + 3 gaps of 2.
    expect(toolbarRowTotalPx(4, [63.4, 58.2, 71.6, 49.2], 136, 2)).toBeCloseTo(384.4, 10);
  });

  test('a single action pays no gap', () => {
    expect(toolbarRowTotalPx(1, [28], 32, 2)).toBe(60);
  });

  test('an empty row is exactly the reserved space', () => {
    expect(toolbarRowTotalPx(0, [], 136, 2)).toBe(136);
  });
});
