/** Image slice 26 (§41) detail rules — see .agents/plans/image-detail-verification.md. */
import { clampDetail as clamp, type Point } from '@dockflow/lib/image/image-detail/catalogue';

/* ---------------- Type ---------------- */

export interface SpacingLimits {
  min: number;
  desired: number;
  max: number;
}

export function justifyLine(
  wordWidths: number[],
  targetWidth: number,
  word: SpacingLimits,
  letter: SpacingLimits,
  glyph: SpacingLimits,
) {
  const gaps = Math.max(0, wordWidths.length - 1);
  const natural = wordWidths.reduce((a, b) => a + b, 0) + gaps * word.desired;
  const slack = targetWidth - natural;
  // Distribute slack over word gaps first, then letter spacing, then
  // glyph scaling — each clamped to its limits, Photoshop order.
  const perGap = gaps > 0 ? slack / gaps : 0;
  const wordSpacing = clamp(word.desired + perGap, word.min, word.max);
  const afterWords = slack - gaps * (wordSpacing - word.desired);
  const letters = Math.max(1, wordWidths.length * 5);
  const letterSpacing = clamp(letter.desired + afterWords / letters, letter.min, letter.max);
  const afterLetters = afterWords - letters * (letterSpacing - letter.desired);
  const glyphScalePct = clamp(
    glyph.desired + (natural > 0 ? (afterLetters / natural) * 100 : 0),
    glyph.min,
    glyph.max,
  );
  const achieved =
    natural +
    gaps * (wordSpacing - word.desired) +
    letters * (letterSpacing - letter.desired) +
    (natural * (glyphScalePct - glyph.desired)) / 100;
  return {
    wordSpacing,
    letterSpacing,
    glyphScalePct,
    achievedWidth: achieved,
    withinLimits:
      wordSpacing >= word.min &&
      wordSpacing <= word.max &&
      letterSpacing >= letter.min &&
      letterSpacing <= letter.max &&
      Math.abs(achieved - targetWidth) < 0.51,
    residual: targetWidth - achieved,
  };
}

export function hyphenationPoints(
  word: string,
  options: {
    zone?: number;
    minPrefix?: number;
    minSuffix?: number;
    hyphenateCapitals?: boolean;
  } = {},
): number[] {
  const minPrefix = options.minPrefix ?? 2;
  const minSuffix = options.minSuffix ?? 2;
  if (/^[A-ZÀ-Ž]/.test(word) && !options.hyphenateCapitals) return [];
  const points: number[] = [];
  const vowel = /[aeiouyáéíóúýàèìòùäëïöü]/i;
  for (let i = minPrefix; i <= word.length - minSuffix; i++) {
    // Break after a vowel before a consonant+vowel (open syllable) or
    // between double consonants.
    const before = word[i - 1]!;
    const at = word[i]!;
    const next = word[i + 1] ?? '';
    if (
      (vowel.test(before) && !vowel.test(at) && vowel.test(next)) ||
      (before.toLowerCase() === at.toLowerCase() && !vowel.test(at)) ||
      (!vowel.test(before) &&
        !vowel.test(at) &&
        vowel.test(word.slice(Math.max(0, i - 3), i)) &&
        vowel.test(word.slice(i, i + 3)))
    )
      points.push(i);
  }
  void options.zone;
  return points;
}

export function composeLines(
  wordWidths: number[],
  lineWidth: number,
  spaceWidth: number,
  mode: 'single-line' | 'paragraph',
) {
  const n = wordWidths.length;
  const lineCost = (from: number, to: number) => {
    // words [from, to)
    const width =
      wordWidths.slice(from, to).reduce((a, b) => a + b, 0) + (to - from - 1) * spaceWidth;
    if (width > lineWidth && to - from > 1) return Number.POSITIVE_INFINITY;
    const slack = lineWidth - width;
    return to === n ? 0 : slack * slack;
  };
  if (mode === 'single-line') {
    const lines: number[][] = [];
    let current: number[] = [];
    let width = 0;
    wordWidths.forEach((w, i) => {
      const added = current.length ? width + spaceWidth + w : w;
      if (added > lineWidth && current.length) {
        lines.push(current);
        current = [i];
        width = w;
      } else {
        current.push(i);
        width = added;
      }
    });
    if (current.length) lines.push(current);
    const demerits = lines.reduce(
      (sum, line, idx) =>
        sum + (idx === lines.length - 1 ? 0 : lineCost(line[0]!, line[line.length - 1]! + 1)),
      0,
    );
    return { lines, demerits };
  }
  const best = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
  const next = new Array<number>(n + 1).fill(n);
  best[n] = 0;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j <= n; j++) {
      const cost = lineCost(i, j);
      if (!Number.isFinite(cost)) break;
      if (cost + best[j]! < best[i]!) {
        best[i] = cost + best[j]!;
        next[i] = j;
      }
    }
  }
  const lines: number[][] = [];
  for (let i = 0; i < n; ) {
    const j = next[i]!;
    lines.push(Array.from({ length: j - i }, (_, k) => i + k));
    i = j;
  }
  return { lines, demerits: best[0]! };
}

export function superSubMetrics(
  fontSize: number,
  prefs: {
    superSizePct?: number;
    superPositionPct?: number;
    subSizePct?: number;
    subPositionPct?: number;
  } = {},
) {
  return {
    superscript: {
      size: (fontSize * (prefs.superSizePct ?? 58.3)) / 100,
      baselineShift: (fontSize * (prefs.superPositionPct ?? 33.3)) / 100,
    },
    subscript: {
      size: (fontSize * (prefs.subSizePct ?? 58.3)) / 100,
      baselineShift: -(fontSize * (prefs.subPositionPct ?? 33.3)) / 100,
    },
    autoLeading: fontSize * 1.2,
  };
}

export function textOnPath(
  path: Point[],
  offset: number,
  options: { flip?: boolean; baseline?: 'ascender' | 'center' | 'descender' } = {},
) {
  const segments: { from: Point; to: Point; length: number }[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const length = Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
    segments.push({ from: path[i - 1]!, to: path[i]!, length });
    total += length;
  }
  const distance = clamp(offset, 0, total);
  let walked = 0;
  for (const seg of segments) {
    if (walked + seg.length >= distance || seg === segments[segments.length - 1]) {
      const t = seg.length ? (distance - walked) / seg.length : 0;
      const angle = Math.atan2(seg.to.y - seg.from.y, seg.to.x - seg.from.x);
      return {
        point: {
          x: seg.from.x + (seg.to.x - seg.from.x) * t,
          y: seg.from.y + (seg.to.y - seg.from.y) * t,
        },
        angleDeg: ((angle * 180) / Math.PI + (options.flip ? 180 : 0) + 360) % 360,
        totalLength: total,
        atEnd: distance >= total,
        baseline: options.baseline ?? 'center',
      };
    }
    walked += seg.length;
  }
  return {
    point: path[0] ?? { x: 0, y: 0 },
    angleDeg: 0,
    totalLength: total,
    atEnd: true,
    baseline: options.baseline ?? 'center',
  };
}

/* ---------------- Shapes ---------------- */

export interface ShapeDescriptor {
  kind: 'rect' | 'rounded-rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'path';
  x: number;
  y: number;
  width: number;
  height: number;
  cornerRadius?: number | undefined;
  sides?: number | undefined;
  starRatio?: number | undefined;
  fill?: string | undefined;
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
  dash?: number[] | undefined;
  pathData?: string | undefined;
}

export function clampCornerRadius(radius: number, width: number, height: number) {
  return clamp(radius, 0, Math.min(width, height) / 2);
}

export function starPoints(
  cx: number,
  cy: number,
  outerRadius: number,
  ratio: number,
  points: number,
): Point[] {
  const inner = outerRadius * clamp(ratio, 0.05, 1);
  const out: Point[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
}

export function normalizeDash(dash: number[], strokeWidth: number): number[] {
  const cleaned = dash.filter((d) => d > 0).map((d) => Math.max(0.1, d));
  if (!cleaned.length) return [];
  const even = cleaned.length % 2 === 1 ? [...cleaned, ...cleaned] : cleaned;
  void strokeWidth;
  return even;
}

const num = (v: number) => Math.round(v * 100) / 100;

export function shapeToSvg(shape: ShapeDescriptor): string {
  const fill = shape.fill ?? '#000000';
  const stroke = shape.stroke
    ? ` stroke="${shape.stroke}" stroke-width="${shape.strokeWidth ?? 1}"${
        shape.dash?.length
          ? ` stroke-dasharray="${normalizeDash(shape.dash, shape.strokeWidth ?? 1).join(' ')}"`
          : ''
      }`
    : '';
  const common = `fill="${fill}"${stroke}`;
  switch (shape.kind) {
    case 'ellipse':
      return `<ellipse cx="${num(shape.x + shape.width / 2)}" cy="${num(shape.y + shape.height / 2)}" rx="${num(shape.width / 2)}" ry="${num(shape.height / 2)}" ${common}/>`;
    case 'line':
      return `<line x1="${num(shape.x)}" y1="${num(shape.y)}" x2="${num(shape.x + shape.width)}" y2="${num(shape.y + shape.height)}" stroke="${shape.stroke ?? fill}" stroke-width="${shape.strokeWidth ?? 1}"/>`;
    case 'polygon':
    case 'star': {
      const pts =
        shape.kind === 'star'
          ? starPoints(
              shape.x + shape.width / 2,
              shape.y + shape.height / 2,
              Math.min(shape.width, shape.height) / 2,
              shape.starRatio ?? 0.5,
              shape.sides ?? 5,
            )
          : starPoints(
              shape.x + shape.width / 2,
              shape.y + shape.height / 2,
              Math.min(shape.width, shape.height) / 2,
              1,
              shape.sides ?? 6,
            ).filter((_, i) => i % 2 === 0);
      return `<polygon points="${pts.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" ${common}/>`;
    }
    case 'path':
      return `<path d="${shape.pathData ?? ''}" ${common}/>`;
    default: {
      const r = clampCornerRadius(shape.cornerRadius ?? 0, shape.width, shape.height);
      return `<rect x="${num(shape.x)}" y="${num(shape.y)}" width="${num(shape.width)}" height="${num(shape.height)}"${r ? ` rx="${num(r)}"` : ''} ${common}/>`;
    }
  }
}

export function shapeToCss(
  shape: ShapeDescriptor,
  type?: { fontFamily?: string; fontSize?: number; letterSpacing?: number },
  style?: { opacity?: number; shadow?: string },
): string {
  const lines = [
    `width: ${num(shape.width)}px;`,
    `height: ${num(shape.height)}px;`,
    `background: ${shape.fill ?? '#000000'};`,
  ];
  const r = clampCornerRadius(shape.cornerRadius ?? 0, shape.width, shape.height);
  if (shape.kind === 'ellipse') lines.push('border-radius: 50%;');
  else if (r) lines.push(`border-radius: ${num(r)}px;`);
  if (shape.stroke)
    lines.push(
      `border: ${shape.strokeWidth ?? 1}px ${shape.dash?.length ? 'dashed' : 'solid'} ${shape.stroke};`,
    );
  if (type?.fontFamily) lines.push(`font-family: ${type.fontFamily};`);
  if (type?.fontSize) lines.push(`font-size: ${type.fontSize}px;`);
  if (type?.letterSpacing) lines.push(`letter-spacing: ${type.letterSpacing}px;`);
  if (style?.opacity !== undefined) lines.push(`opacity: ${style.opacity};`);
  if (style?.shadow) lines.push(`box-shadow: ${style.shadow};`);
  return lines.join('\n');
}

export function parseSvgPaste(svg: string) {
  const unsupported: string[] = [];
  const attr = (tag: string, name: string) => {
    const m = tag.match(new RegExp(`${name}="([^"]*)"`));
    return m ? m[1]! : undefined;
  };
  const f = (v: string | undefined, fallback = 0) => {
    const n = Number.parseFloat(v ?? '');
    return Number.isFinite(n) ? n : fallback;
  };
  const shapes: ShapeDescriptor[] = [];
  for (const match of svg.matchAll(/<(rect|circle|ellipse|line|polygon|path)\b[^>]*>/g)) {
    const tag = match[0];
    const kind = match[1]!;
    const fill = attr(tag, 'fill');
    const stroke = attr(tag, 'stroke');
    if (kind === 'rect')
      shapes.push({
        kind: f(attr(tag, 'rx')) ? 'rounded-rect' : 'rect',
        x: f(attr(tag, 'x')),
        y: f(attr(tag, 'y')),
        width: f(attr(tag, 'width')),
        height: f(attr(tag, 'height')),
        cornerRadius: f(attr(tag, 'rx')),
        fill,
        stroke,
      });
    else if (kind === 'circle' || kind === 'ellipse') {
      const rx = f(attr(tag, 'rx'), f(attr(tag, 'r')));
      const ry = f(attr(tag, 'ry'), f(attr(tag, 'r')));
      shapes.push({
        kind: 'ellipse',
        x: f(attr(tag, 'cx')) - rx,
        y: f(attr(tag, 'cy')) - ry,
        width: rx * 2,
        height: ry * 2,
        fill,
        stroke,
      });
    } else if (kind === 'line')
      shapes.push({
        kind: 'line',
        x: f(attr(tag, 'x1')),
        y: f(attr(tag, 'y1')),
        width: f(attr(tag, 'x2')) - f(attr(tag, 'x1')),
        height: f(attr(tag, 'y2')) - f(attr(tag, 'y1')),
        stroke,
      });
    else if (kind === 'polygon') {
      const pts = (attr(tag, 'points') ?? '')
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter(Number.isFinite);
      const xs = pts.filter((_, i) => i % 2 === 0);
      const ys = pts.filter((_, i) => i % 2 === 1);
      shapes.push({
        kind: 'polygon',
        x: Math.min(...xs, 0),
        y: Math.min(...ys, 0),
        width: Math.max(...xs, 0) - Math.min(...xs, 0),
        height: Math.max(...ys, 0) - Math.min(...ys, 0),
        sides: xs.length,
        fill,
        stroke,
      });
    } else
      shapes.push({
        kind: 'path',
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        pathData: attr(tag, 'd') ?? '',
        fill,
        stroke,
      });
  }
  for (const match of svg.matchAll(/<(image|text|use|foreignObject)\b/g))
    unsupported.push(match[1]!);
  const placement = shapes.length
    ? shapes.some((s) => s.kind === 'path')
      ? 'path'
      : 'shape'
    : 'pixels';
  return {
    shapes,
    placement,
    unsupported,
    note: unsupported.length
      ? `${unsupported.join(', ')} elements paste as pixels (no live shape equivalent).`
      : shapes.length
        ? 'All elements paste as live shapes/paths.'
        : 'No shape elements found; paste lands as pixels.',
  };
}
