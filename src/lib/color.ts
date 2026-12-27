/**
 * CSS colour parsing/normalisation shared by the colour picker and the
 * canvas-based consumers (Monaco, xterm, Mermaid) that only accept hex.
 */

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const clamp255 = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

/** Parse hex / rgb(a) / oklch CSS colours to RGBA for the picker. */
export function parseCssColor(value: string): Rgba | null {
  const text = value.trim().toLowerCase();
  const hex = text.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    const digits = hex[1];
    if (digits.length === 3 || digits.length === 4) {
      return {
        r: parseInt(digits[0] + digits[0], 16),
        g: parseInt(digits[1] + digits[1], 16),
        b: parseInt(digits[2] + digits[2], 16),
        a: digits.length === 4 ? parseInt(digits[3] + digits[3], 16) / 255 : 1,
      };
    }
    if (digits.length === 6 || digits.length === 8) {
      return {
        r: parseInt(digits.slice(0, 2), 16),
        g: parseInt(digits.slice(2, 4), 16),
        b: parseInt(digits.slice(4, 6), 16),
        a: digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1,
      };
    }
    return null;
  }
  const rgb = text.match(
    /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+%?))?\s*\)$/,
  );
  if (rgb) {
    return {
      r: clamp255(Number(rgb[1])),
      g: clamp255(Number(rgb[2])),
      b: clamp255(Number(rgb[3])),
      a: rgb[4] ? (rgb[4].endsWith('%') ? Number(rgb[4].slice(0, -1)) / 100 : Number(rgb[4])) : 1,
    };
  }
  const oklch = text.match(
    /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/,
  );
  if (oklch) {
    const l = oklch[1].endsWith('%') ? Number(oklch[1].slice(0, -1)) / 100 : Number(oklch[1]);
    const c = Number(oklch[2]);
    const h = (Number(oklch[3]) * Math.PI) / 180;
    const a = oklch[4]
      ? oklch[4].endsWith('%')
        ? Number(oklch[4].slice(0, -1)) / 100
        : Number(oklch[4])
      : 1;
    // OKLCH -> OKLab -> linear sRGB -> sRGB
    const labA = c * Math.cos(h);
    const labB = c * Math.sin(h);
    const lms = [
      (l + 0.3963377774 * labA + 0.2158037573 * labB) ** 3,
      (l - 0.1055613458 * labA - 0.0638541728 * labB) ** 3,
      (l - 0.0894841775 * labA - 1.291485548 * labB) ** 3,
    ];
    const linear = [
      4.0767416621 * lms[0] - 3.3077115913 * lms[1] + 0.2309699292 * lms[2],
      -1.2684380046 * lms[0] + 2.6097574011 * lms[1] - 0.3413193965 * lms[2],
      -0.0041960863 * lms[0] - 0.7034186147 * lms[1] + 1.707614701 * lms[2],
    ];
    const [r, g, b] = linear.map((channel) => {
      const srgb =
        channel <= 0.0031308 ? 12.92 * channel : 1.055 * Math.max(channel, 0) ** (1 / 2.4) - 0.055;
      return clamp255(srgb * 255);
    });
    return { r, g, b, a };
  }
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  return null;
}

export function rgbaToHex({ r, g, b, a }: Rgba): string {
  const part = (value: number) => clamp255(value).toString(16).padStart(2, '0');
  const base = `#${part(r)}${part(g)}${part(b)}`;
  return a >= 1 ? base : `${base}${part(a * 255)}`;
}

/** Normalise any parseable CSS colour to hex(+alpha); null if unparseable. */
export function cssColorToHex(value: string): string | null {
  const parsed = parseCssColor(value);
  return parsed ? rgbaToHex(parsed) : null;
}

/** Normalise any CSS colour to #rrggbb[aa]; safe fallback if unparseable. */
export function normalizeCssColor(value: string, fallback: string): string {
  return cssColorToHex(value) ?? cssColorToHex(fallback) ?? '#000000';
}
