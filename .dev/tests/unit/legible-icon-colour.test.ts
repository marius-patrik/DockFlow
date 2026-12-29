import { describe, expect, test } from 'bun:test';
import { parseCssColor } from '../../../packages/client/src/lib/color/parse-css-color';
import { contrastRatio } from '../../../packages/client/src/lib/contrast/contrast-ratio';
import { legibleIconColour } from '../../../packages/client/src/lib/icon-pack/legible-icon-colour';

const WHITE = { r: 255, g: 255, b: 255, a: 1 };
const NEAR_BLACK = { r: 17, g: 17, b: 17, a: 1 };

function ratios(hex: string): [number, number] {
  const colour = parseCssColor(hex.startsWith('#') ? hex : `#${hex}`);
  if (!colour) throw new Error(`unparseable ${hex}`);
  return [contrastRatio(colour, WHITE), contrastRatio(colour, NEAR_BLACK)];
}

describe('legible icon colour', () => {
  test('near-black brand marks lift into the both-schemes band', () => {
    for (const hex of ['000000', '181717']) {
      const [onWhite, onDark] = ratios(legibleIconColour(hex));
      expect(onWhite).toBeGreaterThanOrEqual(3);
      expect(onDark).toBeGreaterThanOrEqual(3);
    }
  });

  test('pale brand marks deepen into the band, hue direction kept', () => {
    for (const hex of ['F7DF1E', 'C5F74F']) {
      const result = legibleIconColour(hex);
      const [onWhite, onDark] = ratios(result);
      expect(onWhite).toBeGreaterThanOrEqual(3);
      expect(onDark).toBeGreaterThanOrEqual(3);
      const colour = parseCssColor(result);
      // Yellow/lime stay yellow/lime: red and green still lead blue.
      expect(colour?.r).toBeGreaterThan(colour?.b ?? 0);
      expect(colour?.g).toBeGreaterThan(colour?.b ?? 0);
    }
  });

  test('mid-tone brand colours pass through untouched', () => {
    expect(legibleIconColour('3178C6')).toBe('3178C6');
    expect(legibleIconColour('#F03C2E')).toBe('#F03C2E');
  });

  test('unparseable values pass through untouched', () => {
    expect(legibleIconColour('currentColor')).toBe('currentColor');
  });
});
