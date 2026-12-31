import { describe, expect, test } from 'bun:test';
import { chunk } from '../../scripts/chunk';
import { pool } from '../../scripts/pool';
import { selectDeletable } from '../../scripts/select-deletable';

describe('cleanup-branches', () => {
  test('selectDeletable keeps protected, current and open-PR heads', () => {
    expect(
      selectDeletable({
        merged: ['dev', 'main', 'agent/a', 'agent/b', 'agent/c', ''],
        openPrHeads: new Set(['agent/b']),
        current: 'agent/c',
      }),
    ).toEqual(['agent/a']);
  });
  test('chunk batches refspecs', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 40)).toEqual([]);
  });
  test('pool preserves order and bounds concurrency', async () => {
    let inFlight = 0;
    let peak = 0;
    const out = await pool([1, 2, 3, 4, 5, 6], 2, async (n) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await Bun.sleep(5);
      inFlight--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12]);
    expect(peak).toBeLessThanOrEqual(2);
  });
});
