import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('colour-vision-safe palette (UX §7)', () => {
  test('setting exists in both schemas, defaults off', () => {
    for (const file of ['settings.yaml', 'settings.json']) {
      expect(read(file)).toContain('appearance.colourVisionSafe');
    }
    expect(read('src/lib/settings-defaults.ts')).toContain("'appearance.colourVisionSafe': false");
  });

  test('settings stamp the html attribute the CSS keys off', () => {
    expect(read('src/lib/settings.ts')).toContain('dataset.colourVision');
    expect(read('src/index.tsx')).toContain("import './colour-vision.css';");
  });

  test('insert/success and delete/destructive sit on blue/orange hues', () => {
    const css = read('src/colour-vision.css');
    const hue = (name: string) => {
      const match = css.match(new RegExp(`${name}: oklch\\([\\d.]+ [\\d.]+ ([\\d.]+)\\)`));
      if (!match) throw new Error(`missing ${name}`);
      return Number(match[1]);
    };
    // Blue axis, not green (~150); orange axis, not red (~25).
    expect(hue('--success')).toBeGreaterThan(220);
    expect(hue('--destructive')).toBeGreaterThan(40);
    expect(hue('--destructive')).toBeLessThan(70);
    expect(hue('--diff-code-insert-background-color')).toBeGreaterThan(220);
    expect(hue('--diff-code-delete-background-color')).toBeGreaterThan(40);
    expect(hue('--diff-code-delete-background-color')).toBeLessThan(70);
  });
});
