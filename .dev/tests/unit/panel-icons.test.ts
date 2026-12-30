import { describe, expect, test } from 'bun:test';
import { readSourceWithParts } from './read-source-with-parts';

/**
 * Regression: `problems` defaulted to `circle-alert`, which existed in
 * the STATIC pack but not ANIMATED, so PanelIcon(problems) rendered an
 * undefined component and crashed the shell (e2e Explorer/palette
 * never opened). Every default icon name must resolve in both packs.
 */
const source = readSourceWithParts('packages/client/src/components/panel-icons.tsx');

function block(name: string): string {
  const start = source.indexOf(`const ${name}`);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = source.indexOf('\n};', start);
  return source.slice(start, end);
}

function keysOf(text: string): Set<string> {
  return new Set(
    [...text.matchAll(/^\s+(?:'([^']+)'|(\w+)):/gm)].map((match) => (match[1] ?? match[2])!),
  );
}

describe('panel icons', () => {
  test('every default panel icon resolves in both animated and static packs', () => {
    const defaults = [...block('DEFAULT_PANEL_ICON').matchAll(/:\s*'([^']+)'/g)].map(
      (match) => match[1]!,
    );
    expect(defaults.length).toBeGreaterThan(0);
    const animated = keysOf(block('ANIMATED'));
    const statik = keysOf(block('STATIC'));
    for (const iconName of defaults) {
      expect(animated.has(iconName)).toBe(true);
      expect(statik.has(iconName)).toBe(true);
    }
  });

  test('icon resolution never renders undefined', () => {
    // Parsed fallback chain of the Icon binding: active pack, then
    // the static pack, then a plain glyph — never undefined.
    const binding = source.slice(source.indexOf('const Icon ='));
    const chain = binding.slice(0, binding.indexOf(';'));
    const operands = chain.split('??').map((operand) => operand.replace(/\s+/g, ' ').trim());
    expect(operands).toEqual([
      'const Icon = (isStatic ? (STATIC[iconName]',
      'STATIC[DEFAULT_PANEL_ICON[panelId]]) : (ANIMATED[iconName]',
      'ANIMATED[DEFAULT_PANEL_ICON[panelId]]))',
      'STATIC[iconName]',
      'CircleAlert',
    ]);
  });
});
