import { describe, expect, test } from 'bun:test';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { renderThemeDefaultsCss } from '../../scripts/generate-theme-css';

describe('diagram shape rail width token (verdict group D, rail off-centre)', () => {
  test('rail width is an adjustable theme variable rendered into the CSS defaults', () => {
    const variable = THEME_VARIABLES.find((entry) => entry.name === '--diagram-rail-width');
    expect(variable?.group).toBe('Diagram');
    expect(variable?.type).toBe('length');
    expect(variable?.dark).toBe('5.5rem');
    expect(variable?.light).toBe('5.5rem');

    const rendered = renderThemeDefaultsCss(THEME_VARIABLES);
    const root = rendered.slice(
      rendered.indexOf(':root {'),
      rendered.indexOf('\n}', rendered.indexOf(':root {')),
    );
    const declarations = new Map(
      [...root.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2]?.trim()]),
    );
    expect(declarations.get('--diagram-rail-width')).toBe('5.5rem');
  });
});
