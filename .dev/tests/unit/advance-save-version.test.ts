import { describe, expect, test } from 'bun:test';
import { advanceSaveVersion } from '../../../packages/client/src/lib/save-queue/advance-save-version';

describe('advanceSaveVersion', () => {
  test('adopts the first known version and only moves forward', () => {
    expect(advanceSaveVersion(undefined, 1)).toBe(1);
    expect(advanceSaveVersion(3, 4)).toBe(4);
    expect(advanceSaveVersion(4, 4)).toBe(4);
    expect(advanceSaveVersion(4, 2)).toBe(4);
  });

  test('unknown candidates leave the known version standing', () => {
    expect(advanceSaveVersion(4, null)).toBe(4);
    expect(advanceSaveVersion(4, undefined)).toBe(4);
    expect(advanceSaveVersion(4, 0)).toBe(4);
    expect(advanceSaveVersion(undefined, null)).toBeUndefined();
  });
});
