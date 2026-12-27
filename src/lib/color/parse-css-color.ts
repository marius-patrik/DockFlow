import { clampToByte } from './clamp-to-byte';
import type { Rgba } from './rgba';

/** Alpha component: number or percent, default opaque. */
function parseAlpha(raw: string | undefined): number {
  if (!raw) return 1;
  return raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);
}

/** Linear sRGB channels -> gamma-encoded RGBA. */
function linearToRgba(linear: number[], a: number): Rgba {
  const [r, g, b] = linear.map((channel) => {
    const srgb =
      channel <= 0.0031308 ? 12.92 * channel : 1.055 * Math.max(channel, 0) ** (1 / 2.4) - 0.055;
    return clampToByte(srgb * 255);
  });
  return { r, g, b, a };
}

/** OKLab (l, a, b) -> RGBA. */
function oklabToRgba(l: number, labA: number, labB: number, a: number): Rgba {
  const lms = [
    (l + 0.3963377774 * labA + 0.2158037573 * labB) ** 3,
    (l - 0.1055613458 * labA - 0.0638541728 * labB) ** 3,
    (l - 0.0894841775 * labA - 1.291485548 * labB) ** 3,
  ];
  return linearToRgba(
    [
      4.0767416621 * lms[0] - 3.3077115913 * lms[1] + 0.2309699292 * lms[2],
      -1.2684380046 * lms[0] + 2.6097574011 * lms[1] - 0.3413193965 * lms[2],
      -0.0041960863 * lms[0] - 0.7034186147 * lms[1] + 1.707614701 * lms[2],
    ],
    a,
  );
}

/**
 * Parse hex / rgb(a) / oklch / oklab / lab / lch / color() CSS colours to
 * RGBA. Computed custom properties come back from Chrome as lab()/color()
 * even when authored as oklch/color-mix, so canvas consumers (Monaco,
 * xterm) depend on those forms parsing.
 */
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
      r: clampToByte(Number(rgb[1])),
      g: clampToByte(Number(rgb[2])),
      b: clampToByte(Number(rgb[3])),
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
    return oklabToRgba(l, c * Math.cos(h), c * Math.sin(h), a);
  }
  const oklab = text.match(
    /^oklab\(\s*([\d.]+%?)\s+(-?[\d.]+)\s+(-?[\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/,
  );
  if (oklab) {
    const l = oklab[1].endsWith('%') ? Number(oklab[1].slice(0, -1)) / 100 : Number(oklab[1]);
    return oklabToRgba(l, Number(oklab[2]), Number(oklab[3]), parseAlpha(oklab[4]));
  }
  // CIE Lab/LCH (D50) -> XYZ D50 -> Bradford to D65 -> linear sRGB.
  const lab = text.match(
    /^lab\(\s*([\d.]+)%?\s+(-?[\d.]+)\s+(-?[\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/,
  );
  const lch = text.match(
    /^lch\(\s*([\d.]+)%?\s+([\d.]+)\s+(-?[\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/,
  );
  if (lab || lch) {
    const match = (lab ?? lch) as RegExpMatchArray;
    const lightness = Number(match[1]);
    const labA = lab
      ? Number(match[2])
      : Number(match[2]) * Math.cos((Number(match[3]) * Math.PI) / 180);
    const labB = lab
      ? Number(match[3])
      : Number(match[2]) * Math.sin((Number(match[3]) * Math.PI) / 180);
    const fy = (lightness + 16) / 116;
    const fx = fy + labA / 500;
    const fz = fy - labB / 200;
    const inverse = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (116 * t - 16) / 903.3);
    // D50 white point, then Bradford adaptation matrix to D65 XYZ.
    const xyz50 = [inverse(fx) * 0.9642, inverse(fy), inverse(fz) * 0.8251];
    const xyz65 = [
      0.9555766 * xyz50[0] - 0.0230393 * xyz50[1] + 0.0631636 * xyz50[2],
      -0.0282895 * xyz50[0] + 1.0099416 * xyz50[1] + 0.0210077 * xyz50[2],
      0.0122982 * xyz50[0] - 0.020483 * xyz50[1] + 1.3299098 * xyz50[2],
    ];
    return linearToRgba(
      [
        3.2404542 * xyz65[0] - 1.5371385 * xyz65[1] - 0.4985314 * xyz65[2],
        -0.969266 * xyz65[0] + 1.8760108 * xyz65[1] + 0.041556 * xyz65[2],
        0.0556434 * xyz65[0] - 0.2040259 * xyz65[1] + 1.0572252 * xyz65[2],
      ],
      parseAlpha(match[4]),
    );
  }
  const colorFn = text.match(
    /^color\(\s*(?:srgb|display-p3)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/,
  );
  if (colorFn) {
    return {
      r: clampToByte(Number(colorFn[1]) * 255),
      g: clampToByte(Number(colorFn[2]) * 255),
      b: clampToByte(Number(colorFn[3]) * 255),
      a: parseAlpha(colorFn[4]),
    };
  }
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  return null;
}
