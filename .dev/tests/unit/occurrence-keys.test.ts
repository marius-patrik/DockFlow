import { describe, expect, test } from 'bun:test';
import { occurrenceKeys } from '../../../packages/client/src/lib/cad/occurrence-keys';
import type { CadSketchEntity } from '../../../packages/client/src/lib/cad-types';

describe('occurrenceKeys', () => {
  test('coincident sketch entities get distinct keys (dev-red duplicate-key blocker)', () => {
    const line: CadSketchEntity = { type: 'line', x1: 20, y1: -10, x2: 20, y2: 10 };
    const circle: CadSketchEntity = { type: 'circle', cx: 0, cy: 0, r: 20 };
    const keys = occurrenceKeys([line, circle, line, circle, line], (entity) =>
      JSON.stringify(entity),
    );
    expect(new Set(keys).size).toBe(5);
    expect(keys[0]).toBe(`${JSON.stringify(line)}#0`);
    expect(keys[2]).toBe(`${JSON.stringify(line)}#1`);
    expect(keys[4]).toBe(`${JSON.stringify(line)}#2`);
    expect(keys[1]).toBe(`${JSON.stringify(circle)}#0`);
    expect(keys[3]).toBe(`${JSON.stringify(circle)}#1`);
  });

  test('keys are stable for the same list and unique under heavy duplication', () => {
    // Seeded RNG: replayable property check over duplicate-heavy lists.
    let state = 0x2f6e2b1;
    const next = () => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
    for (let round = 0; round < 50; round++) {
      const items = Array.from({ length: 40 }, () => Math.floor(next() * 4));
      const keys = occurrenceKeys(items, (item) => `draft-${item}-${item}`);
      expect(new Set(keys).size).toBe(items.length);
      expect(occurrenceKeys(items, (item) => `draft-${item}-${item}`)).toEqual(keys);
    }
    expect(occurrenceKeys([], (item: string) => item)).toEqual([]);
  });
});
