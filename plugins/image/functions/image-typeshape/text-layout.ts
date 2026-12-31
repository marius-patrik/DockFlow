/**
 * Image slice 33 (§48): pure type layout maths. Word widths are
 * measured by the caller (HarfBuzz server-side); everything here
 * is deterministic geometry over those measurements.
 */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface WrappedParagraph {
  lines: string[];
  lineWidths: number[];
  overflow: string;
  visibleLines: number;
}

/** Greedy wrap; boxWidth<=0 is point type (no wrap). */
export function wrapMeasured(
  words: { text: string; width: number }[],
  options: {
    boxWidth: number;
    spaceWidth: number;
    boxHeight?: number;
    lineHeightPx?: number;
  },
): WrappedParagraph {
  if (!words.length) return { lines: [], lineWidths: [], overflow: '', visibleLines: 0 };
  if (options.boxWidth <= 0) {
    const width =
      words.reduce((sum, w) => sum + w.width, 0) + options.spaceWidth * (words.length - 1);
    return {
      lines: [words.map((w) => w.text).join(' ')],
      lineWidths: [width],
      overflow: '',
      visibleLines: 1,
    };
  }
  const lines: string[] = [];
  const lineWidths: number[] = [];
  let line: string[] = [];
  let lineWidth = 0;
  const flush = () => {
    if (line.length) {
      lines.push(line.join(' '));
      lineWidths.push(lineWidth);
      line = [];
      lineWidth = 0;
    }
  };
  for (const word of words) {
    const candidate = line.length ? lineWidth + options.spaceWidth + word.width : word.width;
    if (candidate <= options.boxWidth || !line.length) {
      line.push(word.text);
      lineWidth = candidate;
    } else {
      flush();
      line = [word.text];
      lineWidth = word.width;
    }
  }
  flush();
  const lineHeight = options.lineHeightPx ?? 0;
  if (options.boxHeight && lineHeight > 0 && lines.length * lineHeight > options.boxHeight) {
    const keep = Math.max(1, Math.floor(options.boxHeight / lineHeight));
    return {
      lines: lines.slice(0, keep),
      lineWidths: lineWidths.slice(0, keep),
      overflow: lines.slice(keep).join(' '),
      visibleLines: keep,
    };
  }
  return { lines, lineWidths, overflow: '', visibleLines: lines.length };
}

export type CapsMode = 'none' | 'all' | 'small' | 'title';
export function applyCapsMode(text: string, caps: CapsMode): string {
  if (caps === 'all' || caps === 'small') return text.toUpperCase();
  if (caps === 'title') return text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  return text;
}

/** Small caps render at a reduced size; all caps at full size. */
export function capsFontSize(fontSize: number, caps: CapsMode): number {
  return caps === 'small' ? fontSize * 0.8 : fontSize;
}

export interface CharacterMetrics {
  advance: number;
  leadingPx: number;
  baselineY: number;
  scaledWidth: number;
  scaledHeight: number;
}

export function characterMetrics(input: {
  measuredWidth: number;
  glyphCount: number;
  fontSize: number;
  tracking?: number;
  leadingMultiple?: number;
  baselineShift?: number;
  horizontalScale?: number;
  verticalScale?: number;
  topY?: number;
}): CharacterMetrics {
  const tracking = input.tracking ?? 0;
  const advance = input.measuredWidth + tracking * Math.max(0, input.glyphCount - 1);
  const leadingPx = input.fontSize * (input.leadingMultiple || 1.2);
  return {
    advance,
    leadingPx,
    baselineY: (input.topY ?? 0) + input.fontSize - (input.baselineShift ?? 0),
    scaledWidth: advance * ((input.horizontalScale ?? 100) / 100),
    scaledHeight: input.fontSize * ((input.verticalScale ?? 100) / 100),
  };
}

export type ParagraphAlign = 'left' | 'center' | 'right' | 'justify';
export interface ParagraphLineLayout {
  x: number;
  width: number;
  extraWordSpacing: number;
  y: number;
}

export function paragraphLayout(input: {
  lineWidths: number[];
  wordCounts: number[];
  boxX: number;
  boxY: number;
  boxWidth: number;
  align: ParagraphAlign;
  firstLineIndent?: number;
  leftIndent?: number;
  rightIndent?: number;
  spaceBefore?: number;
  spaceAfter?: number;
  lineHeightPx: number;
}): ParagraphLineLayout[] {
  const left = input.leftIndent ?? 0;
  const right = input.rightIndent ?? 0;
  return input.lineWidths.map((width, i) => {
    const firstIndent = i === 0 ? (input.firstLineIndent ?? 0) : 0;
    const avail = Math.max(0, input.boxWidth - left - right - firstIndent);
    const baseX = input.boxX + left + firstIndent;
    const isLast = i === input.lineWidths.length - 1;
    let x = baseX;
    let extraWordSpacing = 0;
    if (input.align === 'center') x = baseX + (avail - width) / 2;
    else if (input.align === 'right') x = baseX + avail - width;
    else if (input.align === 'justify' && !isLast) {
      const gaps = Math.max(0, (input.wordCounts[i] ?? 1) - 1);
      extraWordSpacing = gaps > 0 ? Math.max(0, avail - width) / gaps : 0;
    }
    return {
      x,
      width: input.align === 'justify' && !isLast ? avail : width,
      extraWordSpacing,
      y: input.boxY + (input.spaceBefore ?? 0) + i * (input.lineHeightPx + (input.spaceAfter ?? 0)),
    };
  });
}

const VOWELS = 'aeiouyáéíóúýäëïöüàèìòùâêîôû';
/** Vowel-group hyphenation split indices (honest partial: no dictionary). */
export function hyphenationPoints(
  word: string,
  options: { minPrefix?: number; minSuffix?: number } = {},
): number[] {
  const minPrefix = options.minPrefix ?? 2;
  const minSuffix = options.minSuffix ?? 2;
  const points: number[] = [];
  const lower = word.toLowerCase();
  for (let i = minPrefix; i <= word.length - minSuffix; i++) {
    const prevVowel = VOWELS.includes(lower[i - 1]!);
    const nextVowel = VOWELS.includes(lower[i]!);
    // Split between a vowel group and following consonant+vowel onset.
    if (prevVowel && !nextVowel && i + 1 < word.length && VOWELS.includes(lower[i + 1]!))
      points.push(i);
  }
  return points;
}

export interface JustificationLimits {
  wordMin: number;
  wordDesired: number;
  wordMax: number;
  letterMin: number;
  letterDesired: number;
  letterMax: number;
  glyphMin: number;
  glyphDesired: number;
  glyphMax: number;
}

export const DEFAULT_JUSTIFICATION: JustificationLimits = {
  wordMin: 80,
  wordDesired: 100,
  wordMax: 133,
  letterMin: 0,
  letterDesired: 0,
  letterMax: 3,
  glyphMin: 97,
  glyphDesired: 100,
  glyphMax: 103,
};

/** Clamp requested justification scaling into dialog limits (%). */
export function clampJustification(
  requested: { word: number; letter: number; glyph: number },
  limits: JustificationLimits = DEFAULT_JUSTIFICATION,
) {
  return {
    word: clamp(requested.word, limits.wordMin, limits.wordMax),
    letter: clamp(requested.letter, limits.letterMin, limits.letterMax),
    glyph: clamp(requested.glyph, limits.glyphMin, limits.glyphMax),
  };
}

export interface PathPoint2 {
  x: number;
  y: number;
}
export interface GlyphPlacement extends PathPoint2 {
  angleDeg: number;
  char: string;
}

/** Place glyphs by advance along a polyline (type on a path). */
export function typeOnPath(
  text: string,
  advances: number[],
  path: PathPoint2[],
  options: { startOffset?: number; flip?: boolean; baselineShift?: number } = {},
): GlyphPlacement[] {
  if (path.length < 2) return [];
  const segments: { from: PathPoint2; to: PathPoint2; length: number; start: number }[] = [];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i]!;
    const to = path[i + 1]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    segments.push({ from, to, length, start: total });
    total += length;
  }
  const flip = options.flip ?? false;
  const shift = (options.baselineShift ?? 0) * (flip ? -1 : 1);
  let cursor = options.startOffset ?? 0;
  const placements: GlyphPlacement[] = [];
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const advance = advances[i] ?? 0;
    const at = flip ? total - cursor - advance / 2 : cursor + advance / 2;
    const seg =
      segments.find((s) => at >= s.start && at <= s.start + s.length) ??
      segments[segments.length - 1]!;
    const t = seg.length === 0 ? 0 : clamp((at - seg.start) / seg.length, 0, 1);
    const x = seg.from.x + (seg.to.x - seg.from.x) * t;
    const y = seg.from.y + (seg.to.y - seg.from.y) * t;
    const angle = Math.atan2(seg.to.y - seg.from.y, seg.to.x - seg.from.x);
    // Normal pointing to the left of travel; flip mirrors glyphs below.
    const nx = Math.sin(angle);
    const ny = -Math.cos(angle);
    placements.push({
      char: chars[i]!,
      x: x + nx * shift,
      y: y + ny * shift,
      angleDeg: ((angle * 180) / Math.PI + (flip ? 180 : 0)) % 360,
    });
    cursor += advance;
  }
  return placements;
}

export const WARP_TEXT_STYLES = [
  'arc',
  'arch',
  'bulge',
  'flag',
  'wave',
  'fish',
  'rise',
  'squeeze',
  'twist',
] as const;
export type WarpTextStyle = (typeof WARP_TEXT_STYLES)[number];

/**
 * Warp Text displacement over normalised box coords (u,v in 0..1).
 * bend -1..1, distortions -1..1. Bend 0 + no distortion = identity.
 */
export function warpTextPoint(
  style: WarpTextStyle,
  u: number,
  v: number,
  bend: number,
  horizontalDistortion = 0,
  verticalDistortion = 0,
): { u: number; v: number } {
  const b = clamp(bend, -1, 1);
  const cx = u - 0.5;
  const cy = v - 0.5;
  let du = 0;
  let dv = 0;
  switch (style) {
    case 'arc':
      dv = -b * 0.5 * (1 - (2 * cx) ** 2) * (1 - v);
      break;
    case 'arch':
      dv = -b * 0.5 * (1 - (2 * cx) ** 2);
      break;
    case 'bulge':
      du = b * 0.3 * cx * (1 - (2 * cy) ** 2);
      dv = b * 0.3 * cy * (1 - (2 * cx) ** 2);
      break;
    case 'flag':
      dv = b * 0.25 * Math.sin(u * Math.PI * 2) * v;
      break;
    case 'wave':
      dv = b * 0.25 * Math.sin(u * Math.PI * 2);
      break;
    case 'fish':
      du = b * 0.3 * cx * (1 - (2 * cy) ** 2);
      dv = -b * 0.2 * cy * (1 - (2 * cx) ** 2);
      break;
    case 'rise':
      dv = -b * 0.5 * u;
      break;
    case 'squeeze':
      du = -b * 0.3 * cx * (1 - (2 * cy) ** 2);
      dv = b * 0.2 * cy;
      break;
    case 'twist': {
      const angle = b * 0.6 * cx;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      du = cx * cos - cy * sin - cx;
      dv = cx * sin + cy * cos - cy;
      break;
    }
  }
  return {
    u: u + du + horizontalDistortion * 0.25 * cx * Math.abs(cy) * 2,
    v: v + dv + verticalDistortion * 0.25 * cy * Math.abs(cx) * 2,
  };
}
