import { describe, expect, test } from 'bun:test';
import { resolveTabHeight } from '../../../packages/client/src/lib/resolve-tab-height';
import { resolveTabSizing } from '../../../packages/client/src/lib/resolve-tab-sizing';
import { shouldCloseOnMiddleClick } from '../../../packages/client/src/lib/should-close-on-middle-click';

describe('resolveTabSizing', () => {
  test('known values pass through', () => {
    expect(resolveTabSizing('fit')).toBe('fit');
    expect(resolveTabSizing('shrink')).toBe('shrink');
    expect(resolveTabSizing('fixed')).toBe('fixed');
  });
  test('unknown values fall back to fit (stock)', () => {
    expect(resolveTabSizing(undefined)).toBe('fit');
    expect(resolveTabSizing('wide')).toBe('fit');
    expect(resolveTabSizing(42)).toBe('fit');
  });
});

describe('resolveTabHeight', () => {
  test('known values pass through, unknown falls back to default', () => {
    expect(resolveTabHeight('default')).toBe('default');
    expect(resolveTabHeight('compact')).toBe('compact');
    expect(resolveTabHeight('spacious')).toBe('spacious');
    expect(resolveTabHeight(undefined)).toBe('default');
    expect(resolveTabHeight('tiny')).toBe('default');
  });
});

describe('shouldCloseOnMiddleClick', () => {
  test('middle button closes an unpinned tab', () => {
    expect(shouldCloseOnMiddleClick(1, false)).toBe(true);
  });
  test('pinned tabs and other buttons are spared', () => {
    expect(shouldCloseOnMiddleClick(1, true)).toBe(false);
    expect(shouldCloseOnMiddleClick(0, false)).toBe(false);
    expect(shouldCloseOnMiddleClick(2, false)).toBe(false);
  });
});
