import { clampToByte } from './clamp-to-byte';
import { NAMED_CSS_COLORS } from './named-css-colors';
import type { Rgba } from './rgba';

/** Alpha component: number, percent or `none`, default opaque. */
function parseAlpha(raw: string | undefined): number {
  if (!raw || raw === 'none') return 1;
  const value = raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);
  return Math.min(1, Math.max(0, value));
}

/** Channel that may be `none` (0) or a percent of `scale`. */
function parseChannel(raw: string, scale: number): number {
  if (raw === 'none') return 0;
  return raw.endsWith('%') ? (Number(raw.slice(0, -1)) / 100) * scale : Number(raw);
}

/** Hue in deg/grad/rad/turn or unitless degrees -> degrees, wrapped. */
function parseHue(raw: string): number {
  if (raw === 'none') return 0;
  const match = raw.match(/^(-?[\d.]+)(deg|grad|rad|turn)?$/);
  if (!match) return Number.NaN;
  const value = Number(match[1]);
  const degrees =
    match[2] === 'grad'
      ? value * 0.9
      : match[2] === 'rad'
        ? (value * 180) / Math.PI
        : match[2] === 'turn'
          ? value * 360
          : value;
  return ((degrees % 360) + 360) % 360;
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

/** RGBA -> linear sRGB channels (0-1). */
function rgbaToLinear({ r, g, b }: Rgba): number[] {
  return [r, g, b].map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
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

/** RGBA -> OKLab (l, a, b). */
function rgbaToOklab(color: Rgba): number[] {
  const [r, g, b] = rgbaToLinear(color);
  const lms = [
    Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
  ];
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

/** CIE Lab (D50) -> RGBA via XYZ D50 -> Bradford D65 -> linear sRGB. */
function labToRgba(lightness: number, labA: number, labB: number, a: number): Rgba {
  const fy = (lightness + 16) / 116;
  const fx = fy + labA / 500;
  const fz = fy - labB / 200;
  const inverse = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (116 * t - 16) / 903.3);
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
    a,
  );
}

/** RGBA -> CIE Lab (D50). */
function rgbaToLab(color: Rgba): number[] {
  const [r, g, b] = rgbaToLinear(color);
  const xyz65 = [
    0.4123907993 * r + 0.3575843395 * g + 0.1804807884 * b,
    0.2126390059 * r + 0.7151686788 * g + 0.0721923152 * b,
    0.0193308187 * r + 0.1191947798 * g + 0.9505321522 * b,
  ];
  const xyz50 = [
    1.0479298208 * xyz65[0] + 0.0229467933 * xyz65[1] - 0.0501922295 * xyz65[2],
    0.0296278157 * xyz65[0] + 0.9904344845 * xyz65[1] - 0.017073799 * xyz65[2],
    -0.0092430582 * xyz65[0] + 0.0150551915 * xyz65[1] + 0.7521316354 * xyz65[2],
  ];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : (903.3 * t + 16) / 116);
  const fx = f(xyz50[0] / 0.9642);
  const fy = f(xyz50[1]);
  const fz = f(xyz50[2] / 0.8251);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** HSL (degrees, 0-1, 0-1) -> RGBA. */
function hslToRgba(hue: number, saturation: number, lightness: number, a: number): Rgba {
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - c / 2;
  const sector = Math.floor(hue / 60) % 6;
  const rgb = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector];
  return {
    r: clampToByte((rgb[0] + m) * 255),
    g: clampToByte((rgb[1] + m) * 255),
    b: clampToByte((rgb[2] + m) * 255),
    a,
  };
}

/** RGBA -> HSL (degrees, 0-1, 0-1); hue 0 when achromatic. */
function rgbaToHsl({ r, g, b }: Rgba): number[] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness];
  const d = max - min;
  const saturation = lightness > 0.5 ? d / (2 - max - min) : d / (max + min);
  const hue =
    max === rn
      ? 60 * (((gn - bn) / d) % 6)
      : max === gn
        ? 60 * ((bn - rn) / d + 2)
        : 60 * ((rn - gn) / d + 4);
  return [((hue % 360) + 360) % 360, saturation, lightness];
}

const NUM = String.raw`-?[\d.]+%?|none`;
const HUE = String.raw`-?[\d.]+(?:deg|grad|rad|turn)?|none`;

/** Split on top-level commas (nested functions keep their commas). */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of text) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current.trim());
  return parts;
}

type MixSpace = 'srgb' | 'srgb-linear' | 'hsl' | 'oklab' | 'oklch' | 'lab' | 'lch';
const POLAR: ReadonlySet<string> = new Set(['hsl', 'oklch', 'lch']);

/** Colour -> interpolation coordinates in a mix space (hue last if polar). */
function toMixCoords(color: Rgba, space: MixSpace): number[] {
  switch (space) {
    case 'srgb':
      return [color.r / 255, color.g / 255, color.b / 255];
    case 'srgb-linear':
      return rgbaToLinear(color);
    case 'hsl': {
      const [h, s, l] = rgbaToHsl(color);
      return [s, l, h];
    }
    case 'oklab':
      return rgbaToOklab(color);
    case 'oklch': {
      const [l, a, b] = rgbaToOklab(color);
      return [l, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
    }
    case 'lab':
      return rgbaToLab(color);
    case 'lch': {
      const [l, a, b] = rgbaToLab(color);
      return [l, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
    }
  }
}

/** Interpolation coordinates in a mix space -> RGBA. */
function fromMixCoords(coords: number[], space: MixSpace, a: number): Rgba {
  switch (space) {
    case 'srgb':
      return {
        r: clampToByte(coords[0] * 255),
        g: clampToByte(coords[1] * 255),
        b: clampToByte(coords[2] * 255),
        a,
      };
    case 'srgb-linear':
      return linearToRgba(coords, a);
    case 'hsl':
      return hslToRgba(((coords[2] % 360) + 360) % 360, coords[0], coords[1], a);
    case 'oklab':
      return oklabToRgba(coords[0], coords[1], coords[2], a);
    case 'oklch': {
      const radians = (coords[2] * Math.PI) / 180;
      return oklabToRgba(
        coords[0],
        coords[1] * Math.cos(radians),
        coords[1] * Math.sin(radians),
        a,
      );
    }
    case 'lab':
      return labToRgba(coords[0], coords[1], coords[2], a);
    case 'lch': {
      const radians = (coords[2] * Math.PI) / 180;
      return labToRgba(coords[0], coords[1] * Math.cos(radians), coords[1] * Math.sin(radians), a);
    }
  }
}

/** Adjust the second hue for the requested interpolation arc. */
function adjustHue(first: number, second: number, method: string): number {
  const diff = second - first;
  if (method === 'longer') {
    if (diff > 0 && diff < 180) return second - 360;
    if (diff < 0 && diff > -180) return second + 360;
    return second;
  }
  if (method === 'increasing') return diff < 0 ? second + 360 : second;
  if (method === 'decreasing') return diff > 0 ? second - 360 : second;
  // shorter (default)
  if (diff > 180) return second - 360;
  if (diff < -180) return second + 360;
  return second;
}

/** Parse one color-mix operand: a colour plus optional trailing percent. */
function parseMixOperand(text: string): { color: Rgba; percent: number | null } | null {
  const trailing = text.match(/^(.*?)\s+(-?[\d.]+)%$/);
  if (trailing) {
    const color = parseCssColor(trailing[1]);
    if (color) return { color, percent: Number(trailing[2]) };
  }
  const color = parseCssColor(text);
  return color ? { color, percent: null } : null;
}

/** color-mix(in <space> [<hue method> hue], c1 [p%], c2 [p%]) -> RGBA. */
function parseColorMix(text: string): Rgba | null {
  const inner = text.match(/^color-mix\((.*)\)$/s);
  if (!inner) return null;
  const parts = splitTopLevel(inner[1]);
  if (parts.length !== 3) return null;
  const head = parts[0].match(
    /^in\s+(srgb-linear|srgb|hsl|oklab|oklch|lab|lch)(?:\s+(shorter|longer|increasing|decreasing)\s+hue)?$/,
  );
  if (!head) return null;
  const space = head[1] as MixSpace;
  const method = head[2] ?? 'shorter';
  const first = parseMixOperand(parts[1]);
  const second = parseMixOperand(parts[2]);
  if (!first || !second) return null;
  let p1 = first.percent;
  let p2 = second.percent;
  if (p1 === null && p2 === null) {
    p1 = 50;
    p2 = 50;
  } else if (p1 === null) {
    p1 = 100 - (p2 as number);
  } else if (p2 === null) {
    p2 = 100 - p1;
  }
  const sum = p1 + p2;
  if (sum <= 0) return null;
  const w1 = p1 / sum;
  const w2 = p2 / sum;
  const alphaScale = sum < 100 ? sum / 100 : 1;
  const coords1 = toMixCoords(first.color, space);
  const coords2 = toMixCoords(second.color, space);
  if (POLAR.has(space)) coords2[2] = adjustHue(coords1[2], coords2[2], method);
  const a1 = first.color.a;
  const a2 = second.color.a;
  const alpha = a1 * w1 + a2 * w2;
  // Premultiply non-hue channels by alpha (hue is never premultiplied).
  const mixed = coords1.map((value, index) => {
    if (POLAR.has(space) && index === 2) return value * w1 + coords2[index] * w2;
    const premultiplied = value * a1 * w1 + coords2[index] * a2 * w2;
    return alpha > 0 ? premultiplied / alpha : premultiplied;
  });
  return fromMixCoords(mixed, space, alpha * alphaScale);
}

/**
 * Parse any CSS colour to RGBA: hex (alpha digits included), rgb(a) /
 * hsl(a) with percent or `none` channels, oklch/oklab/lab/lch with any
 * hue unit, color(srgb|display-p3), the 148 named colours, transparent,
 * and recursive color-mix(). Alpha always comes from the value itself.
 * Computed custom properties come back from Chrome as lab()/color() even
 * when authored as oklch/color-mix, so canvas consumers (Monaco, xterm)
 * depend on those forms parsing. Relative colour syntax and var()
 * chains are browser-resolved and return null here.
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
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const named = NAMED_CSS_COLORS[text];
  if (named) return parseCssColor(named);
  if (text.startsWith('color-mix(')) return parseColorMix(text);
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
    new RegExp(
      String.raw`^rgba?\(\s*(${NUM})[\s,]+(${NUM})[\s,]+(${NUM})(?:\s*[/,]\s*(${NUM}))?\s*\)$`,
    ),
  );
  if (rgb) {
    return {
      r: clampToByte(parseChannel(rgb[1], 255)),
      g: clampToByte(parseChannel(rgb[2], 255)),
      b: clampToByte(parseChannel(rgb[3], 255)),
      a: parseAlpha(rgb[4]),
    };
  }
  const hsl = text.match(
    new RegExp(
      String.raw`^hsla?\(\s*(${HUE})[\s,]+(${NUM})[\s,]+(${NUM})(?:\s*[/,]\s*(${NUM}))?\s*\)$`,
    ),
  );
  if (hsl) {
    return hslToRgba(
      parseHue(hsl[1]),
      Math.min(1, Math.max(0, parseChannel(hsl[2], 1))),
      Math.min(1, Math.max(0, parseChannel(hsl[3], 1))),
      parseAlpha(hsl[4]),
    );
  }
  const oklch = text.match(
    new RegExp(String.raw`^oklch\(\s*(${NUM})\s+(${NUM})\s+(${HUE})(?:\s*\/\s*(${NUM}))?\s*\)$`),
  );
  if (oklch) {
    const l = parseChannel(oklch[1], 1);
    const c = parseChannel(oklch[2], 0.4);
    const h = (parseHue(oklch[3]) * Math.PI) / 180;
    return oklabToRgba(l, c * Math.cos(h), c * Math.sin(h), parseAlpha(oklch[4]));
  }
  const oklab = text.match(
    new RegExp(String.raw`^oklab\(\s*(${NUM})\s+(${NUM})\s+(${NUM})(?:\s*\/\s*(${NUM}))?\s*\)$`),
  );
  if (oklab) {
    return oklabToRgba(
      parseChannel(oklab[1], 1),
      parseChannel(oklab[2], 0.4),
      parseChannel(oklab[3], 0.4),
      parseAlpha(oklab[4]),
    );
  }
  const lab = text.match(
    new RegExp(String.raw`^lab\(\s*(${NUM})\s+(${NUM})\s+(${NUM})(?:\s*\/\s*(${NUM}))?\s*\)$`),
  );
  if (lab) {
    return labToRgba(
      parseChannel(lab[1], 100),
      parseChannel(lab[2], 125),
      parseChannel(lab[3], 125),
      parseAlpha(lab[4]),
    );
  }
  const lch = text.match(
    new RegExp(String.raw`^lch\(\s*(${NUM})\s+(${NUM})\s+(${HUE})(?:\s*\/\s*(${NUM}))?\s*\)$`),
  );
  if (lch) {
    const h = (parseHue(lch[3]) * Math.PI) / 180;
    const c = parseChannel(lch[2], 150);
    return labToRgba(
      parseChannel(lch[1], 100),
      c * Math.cos(h),
      c * Math.sin(h),
      parseAlpha(lch[4]),
    );
  }
  const colorFn = text.match(
    new RegExp(
      String.raw`^color\(\s*(?:srgb|display-p3)\s+(${NUM})\s+(${NUM})\s+(${NUM})(?:\s*\/\s*(${NUM}))?\s*\)$`,
    ),
  );
  if (colorFn) {
    return {
      r: clampToByte(parseChannel(colorFn[1], 255)),
      g: clampToByte(parseChannel(colorFn[2], 255)),
      b: clampToByte(parseChannel(colorFn[3], 255)),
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
