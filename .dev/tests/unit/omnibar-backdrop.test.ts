import { describe, expect, test } from 'bun:test';
import { resolveOmnibarBackdrop } from '../../../packages/client/src/lib/palette/resolve-omnibar-backdrop';

describe('resolveOmnibarBackdrop', () => {
  test('theme style follows the shared overlay-blur token', () => {
    expect(
      resolveOmnibarBackdrop({ style: 'theme', blur: 12, color: '#000000', opacity: 45 }),
    ).toEqual({
      background: 'var(--overlay)',
      filter: 'blur(var(--overlay-blur)) saturate(var(--material-saturation, 1))',
    });
  });

  test('unset style resolves to the theme token', () => {
    expect(
      resolveOmnibarBackdrop({ style: undefined, blur: 12, color: '', opacity: 45 }).filter,
    ).toBe('blur(var(--overlay-blur)) saturate(var(--material-saturation, 1))');
  });

  test('explicit none disables blur', () => {
    expect(
      resolveOmnibarBackdrop({ style: 'none', blur: 24, color: '#000000', opacity: 45 }),
    ).toEqual({ background: 'var(--overlay)', filter: 'none' });
  });

  test('blur and frosted use the configured amount, clamped to the slider range', () => {
    expect(
      resolveOmnibarBackdrop({ style: 'blur', blur: 8, color: '#000000', opacity: 45 }).filter,
    ).toBe('blur(8px)');
    expect(
      resolveOmnibarBackdrop({ style: 'frosted', blur: 8, color: '#112233', opacity: 50 }),
    ).toEqual({
      background: 'color-mix(in oklch, #112233 50%, transparent)',
      filter: 'blur(8px) saturate(160%) brightness(1.05)',
    });
    expect(
      resolveOmnibarBackdrop({ style: 'blur', blur: 400, color: '#000000', opacity: 45 }).filter,
    ).toBe('blur(40px)');
  });

  test('colour style is a flat tint with no filter', () => {
    expect(
      resolveOmnibarBackdrop({ style: 'color', blur: 12, color: '#ff0000', opacity: 30 }),
    ).toEqual({
      background: 'color-mix(in oklch, #ff0000 30%, transparent)',
      filter: 'none',
    });
  });
});
