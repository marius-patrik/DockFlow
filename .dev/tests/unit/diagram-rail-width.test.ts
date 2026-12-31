import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';

const root = path.resolve(import.meta.dir, '../../..');

describe('diagram shape rail width token (verdict group D, rail off-centre)', () => {
  test('rail width is an adjustable theme variable with the CSS default', () => {
    const variable = THEME_VARIABLES.find((entry) => entry.name === '--diagram-rail-width');
    expect(variable?.group).toBe('Diagram');
    expect(variable?.type).toBe('length');
    expect(variable?.dark).toBe('4rem');
    expect(variable?.light).toBe('4rem');

    const css = readFileSync(path.join(root, 'packages/client/src/index.css'), 'utf8');
    expect(css).toContain('--diagram-rail-width: 4rem;');
  });
});
