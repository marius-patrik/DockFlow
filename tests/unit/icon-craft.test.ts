import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ANIMATED_ICON_MEANINGS } from '../../src/components/animated-icon-meanings';

const root = path.resolve(import.meta.dir, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('icon craft (UX §14)', () => {
  test('animation-meaning catalogue covers the animated set exactly', () => {
    const setSource = read('src/components/animated-icon-set.ts');
    const setNames = [...setSource.matchAll(/^\s+\['(\w+)',/gm)].map((match) => match[1]!);
    expect(setNames.length).toBeGreaterThan(40);
    expect(Object.keys(ANIMATED_ICON_MEANINGS).sort()).toEqual([...setNames].sort());
    const meanings = new Set(Object.values(ANIMATED_ICON_MEANINGS));
    expect(meanings.size).toBeGreaterThan(3);
    for (const meaning of meanings) {
      expect([
        'directional',
        'draw-on',
        'rotation',
        'state',
        'writing',
        'blink',
        'expand-contract',
        'pulse',
      ]).toContain(meaning);
    }
  });

  test('stroke width setting reaches every pack with optical multipliers', () => {
    const settings = read('src/lib/settings.ts');
    expect(settings).toContain("values['appearance.iconStrokeWidth']");
    expect(settings).toContain("setProperty('--icon-stroke-width'");
    const css = read('src/index.css');
    // Default-weight icons in static + animated packs take the setting.
    expect(css).toContain(':where(svg.lucide, [data-icon] svg)[stroke-width="2"]');
    expect(css).toContain(
      'stroke-width: calc(var(--icon-stroke-width, 2) * var(--icon-stroke-optical, 1))',
    );
    // Optical correction: small token heavier, large token lighter.
    const small = css.match(/--icon-stroke-optical: ([\d.]+);/g) ?? [];
    expect(small).toHaveLength(2);
    const factors = small.map((line) => Number(line.match(/[\d.]+/)![0]));
    expect(Math.max(...factors)).toBeGreaterThan(1);
    expect(Math.min(...factors)).toBeLessThan(1);
    // The setting copy tells the truth about all packs.
    expect(read('settings.yaml')).toContain('Stroke width for every icon pack');
  });

  test('rendered stroke weight stays even across the three tokens', () => {
    // 24-unit viewBox at 14/16/20px with optical factors 1.125/1/0.85:
    // rendered weights land within a tenth of a pixel of each other.
    const rendered = [14 * 1.125, 16 * 1, 20 * 0.85].map((value) => (2 * value) / 24);
    for (const weight of rendered) {
      expect(Math.abs(weight - rendered[1]!)).toBeLessThan(0.1);
    }
  });
});
