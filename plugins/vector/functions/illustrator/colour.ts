import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';

/** Colour maths for the Vector editor (slice 2): conversions between the
 * colour modes the Colour panel offers, harmony generation, contrast. */
export interface Hsb {
  h: number; // 0..360
  s: number; // 0..100
  b: number; // 0..100
}
export interface Cmyk {
  c: number;
  m: number;
  y: number;
  k: number; // 0..100 each
}
export interface Lab {
  l: number; // 0..100
  a: number;
  b: number;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function hexToHsb(color: string): Hsb {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const r = rgba.r / 255;
  const g = rgba.g / 255;
  const b = rgba.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : (d / max) * 100, b: max * 100 };
}
export function hsbToHex({ h, s, b }: Hsb): string {
  const sat = clamp(s, 0, 100) / 100;
  const val = clamp(b, 0, 100) / 100;
  const c = val * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = val - c;
  const seg = Math.floor((((h % 360) + 360) % 360) / 60);
  const rgb: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r = 0, g = 0, bl = 0] = rgb[seg] ?? [];
  return rgbaToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (bl + m) * 255, a: 1 });
}
export function hexToCmyk(color: string): Cmyk {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const r = rgba.r / 255;
  const g = rgba.g / 255;
  const b = rgba.b / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: ((1 - r - k) / (1 - k)) * 100,
    m: ((1 - g - k) / (1 - k)) * 100,
    y: ((1 - b - k) / (1 - k)) * 100,
    k: k * 100,
  };
}
export function cmykToHex({ c, m, y, k }: Cmyk): string {
  const channel = (value: number) =>
    Math.round(
      255 *
        (1 - Math.min(100, Math.max(0, value)) / 100) *
        (1 - Math.min(100, Math.max(0, k)) / 100),
    )
      .toString(16)
      .padStart(2, '0');
  return `#${channel(c)}${channel(m)}${channel(y)}`;
}
export function hexToLab(color: string): Lab {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const linear = [rgba.r, rgba.g, rgba.b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = linear;
  const xyz = [
    (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047,
    r * 0.2126 + g * 0.7152 + b * 0.0722,
    (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883,
  ];
  const f = xyz.map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return {
    l: 116 * (f[1] ?? 0) - 16,
    a: 500 * ((f[0] ?? 0) - (f[1] ?? 0)),
    b: 200 * ((f[1] ?? 0) - (f[2] ?? 0)),
  };
}
export function grayscaleHex(color: string): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const y = 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
  return rgbaToHex({ r: y, g: y, b: y, a: rgba.a });
}
export function invertHex(color: string): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  return rgbaToHex({ r: 255 - rgba.r, g: 255 - rgba.g, b: 255 - rgba.b, a: rgba.a });
}
export function saturateHex(color: string, amount: number): string {
  const hsb = hexToHsb(color);
  return hsbToHex({ ...hsb, s: clamp(hsb.s + amount, 0, 100) });
}
/** Tint: mix toward white by (100 - tint)% — tint 100 is the full colour. */
export function tintHex(color: string, tint: number): string {
  const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const t = clamp(tint, 0, 100) / 100;
  return rgbaToHex({
    r: rgba.r * t + 255 * (1 - t),
    g: rgba.g * t + 255 * (1 - t),
    b: rgba.b * t + 255 * (1 - t),
    a: rgba.a,
  });
}
export type HarmonyRule =
  'complementary' | 'analogous' | 'monochromatic' | 'triad' | 'tetrad' | 'shades';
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
/** WCAG contrast ratio between two colours (1..21). */
export function contrastRatio(first: string, second: string): number {
  const luminance = (color: string) => {
    const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
    const [r = 0, g = 0, b = 0] = [rgba.r, rgba.g, rgba.b].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = luminance(first);
  const l2 = luminance(second);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
