import { describe, expect, test } from 'bun:test';
import { resolveTouchMode } from '../../../packages/client/src/lib/density/resolve-touch-mode';
import { touchModeApplies } from '../../../packages/client/src/lib/density/touch-mode-applies';

describe('resolveTouchMode', () => {
  test('keeps the three choices', () => {
    expect(resolveTouchMode('auto')).toBe('auto');
    expect(resolveTouchMode('on')).toBe('on');
    expect(resolveTouchMode('off')).toBe('off');
  });

  test('legacy booleans migrate to the pinned choice', () => {
    expect(resolveTouchMode(true)).toBe('on');
    expect(resolveTouchMode(false)).toBe('off');
  });

  test('missing and junk follow the pointer', () => {
    expect(resolveTouchMode(undefined)).toBe('auto');
    expect(resolveTouchMode(null)).toBe('auto');
    expect(resolveTouchMode('sometimes')).toBe('auto');
    expect(resolveTouchMode(42)).toBe('auto');
  });
});

describe('touchModeApplies', () => {
  test('auto follows the primary pointer', () => {
    expect(touchModeApplies('auto', true)).toBe(true);
    expect(touchModeApplies('auto', false)).toBe(false);
  });

  test('pinned choices win over the pointer', () => {
    expect(touchModeApplies('on', false)).toBe(true);
    expect(touchModeApplies('off', true)).toBe(false);
  });
});
