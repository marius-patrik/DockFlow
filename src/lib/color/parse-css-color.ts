import { clampToByte } from './clamp-to-byte';
import { NAMED_CSS_COLORS } from './named-css-colors';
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

/** Split on commas that are not nested inside parentheses. */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (text[i] === ',' && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

/** RGBA -> OKLab triple (inverse of oklabToRgba). */
function rgbaToOklab({ r, g, b }: Rgba): [number, number, number] {
  const linear = [r, g, b].map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  const lms = [
    0.4122214708 * linear[0] + 0.5363325363 * linear[1] + 0.0514459929 * linear[2],
    0.2119034982 * linear[0] + 0.6806995451 * linear[1] + 0.1073969566 * linear[2],
    0.0883024619 * linear[0] + 0.2817188376 * linear[1] + 0.6299787005 * linear[2],
  ].map((value) => Math.cbrt(value));
  return [
    0.2104542553 * lms[0] + 0.793617785 * lms[1] - 0.0040720468 * lms[2],
    1.9779984951 * lms[0] - 2.428592205 * lms[1] + 0.4505937099 * lms[2],
    0.0259040371 * lms[0] + 0.7827717662 * lms[1] - 0.808675766 * lms[2],
  ];
}

/**
 * color-mix(in <space>, <colour> [<pct>%], <colour> [<pct>%]) with
 * srgb / srgb-linear / oklab / oklch interpolation, premultiplied
 * alpha, and the spec's percentage normalisation (a sum under 100%
 * scales alpha down). Hue interpolation in oklch is the shorter arc.
 */
function parseColorMix(text: string): Rgba | null {
  const inner = text.match(/^color-mix\((.*)\)$/s)?.[1];
  if (!inner) return null;
  const parts = splitTopLevel(inner);
  if (parts.length !== 3) return null;
  const space = parts[0].match(/^in\s+(srgb|srgb-linear|oklab|oklch)$/)?.[1];
  if (!space) return null;
  const stops = parts.slice(1).map((part) => {
    const match = part.match(/^(.*?)\s+([\d.]+)%$/s);
    const colour = parseCssColor(match ? match[1] : part);
    return colour ? { colour, pct: match ? Number(match[2]) : null } : null;
  });
  if (!stops[0] || !stops[1]) return null;
  let [p1, p2] = [stops[0].pct, stops[1].pct];
  if (p1 === null && p2 === null) [p1, p2] = [50, 50];
  else if (p1 === null) p1 = 100 - (p2 as number);
  else if (p2 === null) p2 = 100 - p1;
  const sum = p1 + p2;
  if (sum <= 0) return null;
  const alphaScale = sum < 100 ? sum / 100 : 1;
  const w1 = p1 / sum;
  const w2 = p2 / sum;
  const [c1, c2] = [stops[0].colour, stops[1].colour];
  const alpha = (c1.a * w1 + c2.a * w2) * alphaScale;
  // Premultiply by each colour's own alpha, un-premultiply by the mix.
  const premix = (v1: number, v2: number) =>
    alpha > 0 ? (v1 * c1.a * w1 + v2 * c2.a * w2) / (alpha / alphaScale) : 0;
  if (space === 'srgb') {
    return {
      r: clampToByte(premix(c1.r, c2.r)),
      g: clampToByte(premix(c1.g, c2.g)),
      b: clampToByte(premix(c1.b, c2.b)),
      a: alpha,
    };
  }
  if (space === 'srgb-linear') {
    const toLinear = (v: number) => {
      const srgb = v / 255;
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    };
    return linearToRgba(
      [
        premix(toLinear(c1.r), toLinear(c2.r)),
        premix(toLinear(c1.g), toLinear(c2.g)),
        premix(toLinear(c1.b), toLinear(c2.b)),
      ],
      alpha,
    );
  }
  const lab1 = rgbaToOklab(c1);
  const lab2 = rgbaToOklab(c2);
  if (space === 'oklab') {
    return oklabToRgba(
      premix(lab1[0], lab2[0]),
      premix(lab1[1], lab2[1]),
      premix(lab1[2], lab2[2]),
      alpha,
    );
  }
  const polar = (lab: [number, number, number]) =>
    [lab[0], Math.hypot(lab[1], lab[2]), Math.atan2(lab[2], lab[1])] as const;
  const [l1, ch1, h1] = polar(lab1);
  const [l2, ch2, h2] = polar(lab2);
  let hueDelta = h2 - h1;
  if (hueDelta > Math.PI) hueDelta -= 2 * Math.PI;
  if (hueDelta < -Math.PI) hueDelta += 2 * Math.PI;
  const hueWeight = alpha > 0 ? (c2.a * w2) / (alpha / alphaScale) : 0;
  const hue = h1 + hueDelta * hueWeight;
  const lightness = premix(l1, l2);
  const chroma = premix(ch1, ch2);
  return oklabToRgba(lightness, chroma * Math.cos(hue), chroma * Math.sin(hue), alpha);
}

/**
 * Parse hex / rgb(a) / hsl(a) / oklch / oklab / lab / lch / color() /
 * color-mix() / named CSS colours to RGBA, so a colour var accepts the
 * same formats in canvas consumers (Monaco, xterm, Mermaid) as in CSS.
 * Computed custom properties come back from Chrome as lab()/color()
 * even when authored as oklch/color-mix, so those forms parse too.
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
  const hsl = text.match(
    /^hsla?\(\s*(-?[\d.]+)(deg|rad|turn|grad)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:\s*[/,]\s*([\d.]+%?))?\s*\)$/,
  );
  if (hsl) {
    const unitScale = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 } as const;
    const hue =
      (((Number(hsl[1]) * unitScale[(hsl[2] as keyof typeof unitScale) ?? 'deg']) % 360) + 360) %
      360;
    const saturation = Math.min(100, Math.max(0, Number(hsl[3]))) / 100;
    const lightness = Math.min(100, Math.max(0, Number(hsl[4]))) / 100;
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = lightness - chroma / 2;
    const sector = [
      [chroma, x, 0],
      [x, chroma, 0],
      [0, chroma, x],
      [0, x, chroma],
      [x, 0, chroma],
      [chroma, 0, x],
    ][Math.floor(hue / 60) % 6];
    return {
      r: clampToByte((sector[0] + m) * 255),
      g: clampToByte((sector[1] + m) * 255),
      b: clampToByte((sector[2] + m) * 255),
      a: parseAlpha(hsl[5]),
    };
  }
  if (text.startsWith('color-mix(')) return parseColorMix(text);
  const named = NAMED_CSS_COLORS[text];
  if (named) return { r: named[0], g: named[1], b: named[2], a: 1 };
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  return null;
}
