import { describe, expect, test } from 'bun:test';
import { statusItemShedClass } from '../../src/lib/status-item-shed-class';

describe('statusItemShedClass', () => {
  test('lowest priority sheds first, highest survives longest', () => {
    expect(statusItemShedClass(undefined, 'statusbar')).toBe('max-[980px]:hidden');
    expect(statusItemShedClass(10, 'statusbar')).toBe('max-[980px]:hidden');
    expect(statusItemShedClass(30, 'statusbar')).toBe('max-[760px]:hidden');
    expect(statusItemShedClass(60, 'statusbar')).toBe('max-[560px]:hidden');
    expect(statusItemShedClass(90, 'statusbar')).toBe('');
  });

  test('sidebar placement never sheds', () => {
    expect(statusItemShedClass(0, 'sidebar')).toBe('');
    expect(statusItemShedClass(undefined, 'sidebar')).toBe('');
  });
});
