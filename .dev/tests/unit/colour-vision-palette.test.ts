import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveColourVisionPreset } from '../../../packages/client/src/lib/accessibility/resolve-colour-vision-preset';

const root = join(import.meta.dir, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

/** Hue of `name` inside the first CSS block for `preset`. */
function hue(preset: string, name: string): number {
  const css = read('packages/client/src/colour-vision.css');
  const block = css.split(`html[data-colour-vision="${preset}"] {`)[1];
  if (!block) throw new Error(`missing ${preset} block`);
  const match = block.match(new RegExp(`${name}: oklch\\([\\d.]+ [\\d.]+ ([\\d.]+)\\)`));
  if (!match) throw new Error(`missing ${name} in ${preset}`);
  return Number(match[1]);
}

describe('colour-vision-safe palettes (UX §7)', () => {
  test('preset setting exists in both schemas, defaults off', () => {
    for (const file of ['settings.yaml', 'settings.json']) {
      expect(read(file)).toContain('appearance.colourVisionSafe');
      expect(read(file)).toContain('blue-yellow');
    }
    expect(read('packages/client/src/lib/settings-defaults.ts')).toContain(
      "'appearance.colourVisionSafe': 'off'",
    );
  });

  test('stored values resolve to the preset they mean', () => {
    // Legacy boolean: true was the red-green palette, false was off.
    expect(resolveColourVisionPreset(true)).toBe('red-green');
    expect(resolveColourVisionPreset(false)).toBe('off');
    expect(resolveColourVisionPreset('red-green')).toBe('red-green');
    expect(resolveColourVisionPreset('blue-yellow')).toBe('blue-yellow');
    expect(resolveColourVisionPreset('off')).toBe('off');
    expect(resolveColourVisionPreset('junk')).toBe('off');
    expect(resolveColourVisionPreset(undefined)).toBe('off');
  });

  test('settings stamp the html attribute the CSS keys off', () => {
    expect(read('packages/client/src/lib/settings.ts')).toContain('dataset.colourVision');
    expect(read('packages/client/src/index.tsx')).toContain("import './colour-vision.css';");
  });

  test('red-green preset: insert/success and delete/destructive sit on blue/orange hues', () => {
    // Blue axis, not green (~150); orange axis, not red (~25).
    expect(hue('red-green', '--success')).toBeGreaterThan(220);
    expect(hue('red-green', '--destructive')).toBeGreaterThan(40);
    expect(hue('red-green', '--destructive')).toBeLessThan(70);
    expect(hue('red-green', '--diff-code-insert-background-color')).toBeGreaterThan(220);
    expect(hue('red-green', '--diff-code-delete-background-color')).toBeGreaterThan(40);
    expect(hue('red-green', '--diff-code-delete-background-color')).toBeLessThan(70);
  });

  test('blue-yellow preset: status colours sit on cyan/red/magenta, clear of blue and yellow', () => {
    // Tritanopia keeps cyan vs red; yellow (~75-90) and blue (~240)
    // status hues are the pair it collapses, so none may appear.
    expect(hue('blue-yellow', '--success')).toBeGreaterThan(175);
    expect(hue('blue-yellow', '--success')).toBeLessThan(215);
    expect(hue('blue-yellow', '--destructive')).toBeLessThan(35);
    expect(hue('blue-yellow', '--warning')).toBeGreaterThan(320);
    expect(hue('blue-yellow', '--info')).toBeGreaterThan(175);
    expect(hue('blue-yellow', '--info')).toBeLessThan(215);
    expect(hue('blue-yellow', '--diff-code-insert-background-color')).toBeGreaterThan(175);
    expect(hue('blue-yellow', '--diff-code-insert-background-color')).toBeLessThan(215);
    expect(hue('blue-yellow', '--diff-code-delete-background-color')).toBeLessThan(35);
  });
});
