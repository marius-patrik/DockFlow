import type { HarmonyRule } from './colour';
import { clamp } from './colour-clamp';
import { hexToHsb } from './hex-to-hsb';
import { hsbToHex } from './hsb-to-hex';

export function harmonyColors(base: string, rule: HarmonyRule): string[] {
  const { h, s, b } = hexToHsb(base);
  const at = (dh: number, ds = 0, db = 0) =>
    hsbToHex({ h: h + dh, s: clamp(s + ds, 0, 100), b: clamp(b + db, 0, 100) });
  switch (rule) {
    case 'complementary':
      return [base, at(180), at(0, -30, 20), at(180, -30, 20), at(0, 0, -25)];
    case 'analogous':
      return [at(-60), at(-30), base, at(30), at(60)];
    case 'monochromatic':
      return [at(0, -45, 30), at(0, -22, 15), base, at(0, 10, -18), at(0, 18, -36)];
    case 'triad':
      return [base, at(120), at(240), at(120, -35, 20), at(240, -35, 20)];
    case 'tetrad':
      return [base, at(90), at(180), at(270)];
    case 'shades':
      return [at(0, 0, 35), at(0, 0, 18), base, at(0, 0, -18), at(0, 0, -36)];
  }
}
