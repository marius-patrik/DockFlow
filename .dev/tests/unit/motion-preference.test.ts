import { describe, expect, test } from 'bun:test';
import { motionAllowsAnimation } from '../../../packages/client/src/lib/motion-preference/motion-allows-animation';
import { resolveMotionPreference } from '../../../packages/client/src/lib/motion-preference/resolve-motion-preference';

describe('resolveMotionPreference', () => {
  test('full overrides the OS in both states', () => {
    expect(resolveMotionPreference('full', false)).toBe('full');
    expect(resolveMotionPreference('full', true)).toBe('full');
  });

  test('reduced and off always still motion', () => {
    expect(resolveMotionPreference('reduced', false)).toBe('reduced');
    expect(resolveMotionPreference('reduced', true)).toBe('reduced');
    expect(resolveMotionPreference('off', false)).toBe('off');
    expect(resolveMotionPreference('off', true)).toBe('off');
  });

  test('system follows the OS', () => {
    expect(resolveMotionPreference('system', false)).toBe('full');
    expect(resolveMotionPreference('system', true)).toBe('reduced');
  });

  test('unknown or missing values follow the OS like system', () => {
    for (const value of [undefined, null, '', 'banana', 42, true, {}]) {
      expect(resolveMotionPreference(value, false)).toBe('full');
      expect(resolveMotionPreference(value, true)).toBe('reduced');
    }
  });
});

describe('motionAllowsAnimation', () => {
  test('only the full preference animates', () => {
    expect(motionAllowsAnimation('full')).toBe(true);
    expect(motionAllowsAnimation('reduced')).toBe(false);
    expect(motionAllowsAnimation('off')).toBe(false);
  });
});
