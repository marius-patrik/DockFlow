import { describe, expect, test } from 'bun:test';
import { THEME_VARIABLES } from '@/lib/theme-registry';

describe('status item radius', () => {
  test('defaults to the configurable button radius in both modes', () => {
    const variable = THEME_VARIABLES.find((v) => v.name === '--statusbar-item-radius');
    expect(variable?.dark).toBe('var(--button-radius)');
    expect(variable?.light).toBe('var(--button-radius)');
  });
});
