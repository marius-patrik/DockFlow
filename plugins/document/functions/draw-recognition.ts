/**
 * Ink to Text / Ink to Math recognition (Word Draw parity §4):
 * $1-style point-cloud template matching over printed capitals,
 * digits and math symbols, with x-gap character segmentation.
 * Runs server-side via document.draw.recognize; pure engine shared
 * with the Draw bar. Contract: .agents/notes/requirements/document-draw.md.
 */
import { type InkStroke, strokeBounds } from './draw';

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Template strokes in a unit box, y down. Printed capitals + digits. */
const GLYPHS: Record<string, [number, number][][]> = {
  A: [
    [
      [0, 1],
      [0.5, 0],
      [1, 1],
    ],
    [
      [0.25, 0.6],
      [0.75, 0.6],
    ],
  ],
  B: [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [0, 0],
      [0.6, 0],
      [0.75, 0.25],
      [0.6, 0.5],
      [0, 0.5],
    ],
    [
      [0, 0.5],
      [0.7, 0.5],
      [0.85, 0.75],
      [0.7, 1],
      [0, 1],
    ],
  ],
  C: [
    [
      [0.85, 0.2],
      [0.5, 0],
      [0.15, 0.25],
      [0.15, 0.75],
      [0.5, 1],
      [0.85, 0.8],
    ],
  ],
  D: [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [0, 0],
      [0.55, 0],
      [0.9, 0.5],
      [0.55, 1],
      [0, 1],
    ],
  ],
  E: [
    [
      [0.8, 0],
      [0, 0],
      [0, 1],
      [0.8, 1],
    ],
    [
      [0, 0.5],
      [0.65, 0.5],
    ],
  ],
  F: [
    [
      [0.8, 0],
      [0, 0],
      [0, 1],
    ],
    [
      [0, 0.5],
      [0.65, 0.5],
    ],
  ],
  G: [
    [
      [0.85, 0.2],
      [0.5, 0],
      [0.15, 0.25],
      [0.15, 0.75],
      [0.5, 1],
      [0.9, 1],
      [0.9, 0.6],
      [0.55, 0.6],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [1, 0],
      [1, 1],
    ],
    [
      [0, 0.5],
      [1, 0.5],
    ],
  ],
  I: [
    [
      [0.5, 0],
      [0.5, 1],
    ],
    [
      [0.2, 0],
      [0.8, 0],
    ],
    [
      [0.2, 1],
      [0.8, 1],
    ],
  ],
  J: [
    [
      [0.8, 0],
      [0.8, 0.8],
      [0.5, 1],
      [0.15, 0.85],
    ],
  ],
  K: [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [0.85, 0],
      [0, 0.55],
    ],
    [
      [0.25, 0.4],
      [0.9, 1],
    ],
  ],
  L: [
    [
      [0, 0],
      [0, 1],
      [0.8, 1],
    ],
  ],
  M: [
    [
      [0, 1],
      [0, 0],
      [0.5, 0.55],
      [1, 0],
      [1, 1],
    ],
  ],
  N: [
    [
      [0, 1],
      [0, 0],
      [1, 1],
      [1, 0],
    ],
  ],
  O: [
    [
      [0.5, 0],
      [0.9, 0.2],
      [1, 0.5],
      [0.9, 0.8],
      [0.5, 1],
      [0.1, 0.8],
      [0, 0.5],
      [0.1, 0.2],
      [0.5, 0],
    ],
  ],
  P: [
    [
      [0, 1],
      [0, 0],
      [0.65, 0],
      [0.85, 0.25],
      [0.65, 0.5],
      [0, 0.5],
    ],
  ],
  Q: [
    [
      [0.5, 0],
      [0.9, 0.2],
      [1, 0.5],
      [0.9, 0.8],
      [0.5, 1],
      [0.1, 0.8],
      [0, 0.5],
      [0.1, 0.2],
      [0.5, 0],
    ],
    [
      [0.6, 0.75],
      [1, 1],
    ],
  ],
  R: [
    [
      [0, 1],
      [0, 0],
      [0.65, 0],
      [0.85, 0.25],
      [0.65, 0.5],
      [0, 0.5],
    ],
    [
      [0.45, 0.5],
      [0.9, 1],
    ],
  ],
  S: [
    [
      [0.85, 0.15],
      [0.5, 0],
      [0.15, 0.2],
      [0.2, 0.45],
      [0.8, 0.6],
      [0.85, 0.85],
      [0.5, 1],
      [0.15, 0.85],
    ],
  ],
  T: [
    [
      [0, 0],
      [1, 0],
    ],
    [
      [0.5, 0],
      [0.5, 1],
    ],
  ],
  U: [
    [
      [0, 0],
      [0, 0.75],
      [0.25, 1],
      [0.75, 1],
      [1, 0.75],
      [1, 0],
    ],
  ],
  V: [
    [
      [0, 0],
      [0.5, 1],
      [1, 0],
    ],
  ],
  W: [
    [
      [0, 0],
      [0.2, 1],
      [0.5, 0.35],
      [0.8, 1],
      [1, 0],
    ],
  ],
  X: [
    [
      [0, 0],
      [1, 1],
    ],
    [
      [1, 0],
      [0, 1],
    ],
  ],
  Y: [
    [
      [0, 0],
      [0.5, 0.45],
      [1, 0],
    ],
    [
      [0.5, 0.45],
      [0.5, 1],
    ],
  ],
  Z: [
    [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
  ],
  '0': [
    [
      [0.5, 0],
      [0.85, 0.15],
      [0.9, 0.5],
      [0.85, 0.85],
      [0.5, 1],
      [0.15, 0.85],
      [0.1, 0.5],
      [0.15, 0.15],
      [0.5, 0],
    ],
  ],
  '1': [
    [
      [0.3, 0.2],
      [0.55, 0],
      [0.55, 1],
    ],
    [
      [0.3, 1],
      [0.8, 1],
    ],
  ],
  '2': [
    [
      [0.15, 0.25],
      [0.5, 0],
      [0.85, 0.2],
      [0.8, 0.5],
      [0.1, 1],
      [0.9, 1],
    ],
  ],
  '3': [
    [
      [0.15, 0.15],
      [0.55, 0],
      [0.8, 0.25],
      [0.55, 0.5],
      [0.8, 0.75],
      [0.55, 1],
      [0.15, 0.85],
    ],
  ],
  '4': [
    [
      [0.65, 1],
      [0.65, 0],
      [0.05, 0.7],
      [0.95, 0.7],
    ],
  ],
  '5': [
    [
      [0.85, 0],
      [0.15, 0],
      [0.15, 0.45],
      [0.6, 0.4],
      [0.85, 0.65],
      [0.7, 0.95],
      [0.3, 1],
      [0.1, 0.85],
    ],
  ],
  '6': [
    [
      [0.8, 0.15],
      [0.4, 0.3],
      [0.15, 0.65],
      [0.25, 0.95],
      [0.6, 1],
      [0.85, 0.8],
      [0.75, 0.55],
      [0.4, 0.5],
      [0.15, 0.65],
    ],
  ],
  '7': [
    [
      [0.05, 0],
      [0.95, 0],
      [0.4, 1],
    ],
  ],
  '8': [
    [
      [0.5, 0.5],
      [0.2, 0.3],
      [0.3, 0.05],
      [0.7, 0.05],
      [0.8, 0.3],
      [0.5, 0.5],
      [0.15, 0.75],
      [0.3, 1],
      [0.7, 1],
      [0.85, 0.75],
      [0.5, 0.5],
    ],
  ],
  '9': [
    [
      [0.2, 0.85],
      [0.6, 0.7],
      [0.85, 0.35],
      [0.75, 0.05],
      [0.4, 0],
      [0.15, 0.2],
      [0.25, 0.45],
      [0.6, 0.5],
      [0.85, 0.35],
    ],
  ],
};

const MATH_GLYPHS: Record<string, [number, number][][]> = {
  '+': [
    [
      [0.5, 0.1],
      [0.5, 0.9],
    ],
    [
      [0.1, 0.5],
      [0.9, 0.5],
    ],
  ],
  '−': [
    [
      [0.1, 0.5],
      [0.9, 0.5],
    ],
  ],
  '=': [
    [
      [0.1, 0.35],
      [0.9, 0.35],
    ],
    [
      [0.1, 0.65],
      [0.9, 0.65],
    ],
  ],
  '×': [
    [
      [0.15, 0.15],
      [0.85, 0.85],
    ],
    [
      [0.85, 0.15],
      [0.15, 0.85],
    ],
  ],
  '÷': [
    [
      [0.1, 0.5],
      [0.9, 0.5],
    ],
    [
      [0.5, 0.2],
      [0.52, 0.22],
    ],
    [
      [0.5, 0.78],
      [0.52, 0.8],
    ],
  ],
  '√': [
    [
      [0.05, 0.55],
      [0.3, 0.55],
      [0.45, 0.95],
      [0.65, 0.1],
      [0.95, 0.1],
    ],
  ],
  π: [
    [
      [0.05, 0.25],
      [0.95, 0.25],
    ],
    [
      [0.3, 0.25],
      [0.3, 0.9],
    ],
    [
      [0.7, 0.25],
      [0.7, 0.9],
    ],
  ],
  '∞': [
    [
      [0.5, 0.5],
      [0.2, 0.25],
      [0.05, 0.5],
      [0.2, 0.75],
      [0.5, 0.5],
      [0.8, 0.25],
      [0.95, 0.5],
      [0.8, 0.75],
      [0.5, 0.5],
    ],
  ],
  α: [
    [
      [0.75, 0.35],
      [0.45, 0.3],
      [0.2, 0.55],
      [0.35, 0.85],
      [0.65, 0.8],
      [0.8, 0.45],
      [0.95, 0.85],
    ],
  ],
  β: [
    [
      [0.35, 0.05],
      [0.35, 0.95],
    ],
    [
      [0.35, 0.3],
      [0.65, 0.25],
      [0.75, 0.45],
      [0.55, 0.6],
      [0.8, 0.75],
      [0.6, 0.95],
      [0.35, 0.9],
    ],
  ],
  '∑': [
    [
      [0.9, 0.1],
      [0.15, 0.1],
      [0.55, 0.5],
      [0.15, 0.9],
      [0.9, 0.9],
    ],
  ],
  '∫': [
    [
      [0.65, 0.05],
      [0.45, 0.3],
      [0.5, 0.7],
      [0.35, 0.95],
    ],
  ],
  '(': [
    [
      [0.7, 0.05],
      [0.35, 0.3],
      [0.3, 0.5],
      [0.35, 0.7],
      [0.7, 0.95],
    ],
  ],
  ')': [
    [
      [0.3, 0.05],
      [0.65, 0.3],
      [0.7, 0.5],
      [0.65, 0.7],
      [0.3, 0.95],
    ],
  ],
  '<': [
    [
      [0.85, 0.1],
      [0.15, 0.5],
      [0.85, 0.9],
    ],
  ],
  '>': [
    [
      [0.15, 0.1],
      [0.85, 0.5],
      [0.15, 0.9],
    ],
  ],
  '/': [
    [
      [0.75, 0.05],
      [0.25, 0.95],
    ],
  ],
  x: [
    [
      [0.15, 0.2],
      [0.85, 0.8],
    ],
    [
      [0.85, 0.2],
      [0.15, 0.8],
    ],
  ],
};

function resampleCloud(
  strokes: { x: number; y: number }[][],
  count = 48,
): { x: number; y: number }[] {
  const segments: { a: { x: number; y: number }; b: { x: number; y: number }; len: number }[] = [];
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i++) {
      const a = stroke[i - 1];
      const b = stroke[i];
      if (!a || !b) continue;
      const len = dist(a, b);
      segments.push({ a, b, len });
      total += len;
    }
    if (stroke.length === 1) segments.push({ a: stroke[0]!, b: stroke[0]!, len: 0 });
  }
  if (total === 0) return strokes.flat().slice(0, count);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    let target = (i / (count - 1)) * total;
    for (const seg of segments) {
      if (target <= seg.len || seg === segments[segments.length - 1]) {
        const t = seg.len === 0 ? 0 : clamp(target / seg.len, 0, 1);
        out.push({ x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t });
        break;
      }
      target -= seg.len;
    }
  }
  return out;
}

function normalizeCloud(points: { x: number; y: number }[]): { x: number; y: number }[] {
  if (points.length === 0) return points;
  const minX = Math.min(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const scale = Math.max(
    Math.max(...points.map((p) => p.x)) - minX,
    Math.max(...points.map((p) => p.y)) - minY,
    1e-6,
  );
  return points.map((p) => ({ x: (p.x - minX) / scale, y: (p.y - minY) / scale }));
}

function cloudDistance(a: { x: number; y: number }[], b: { x: number; y: number }[]): number {
  const mean = (from: { x: number; y: number }[], to: { x: number; y: number }[]) =>
    from.reduce((sum, p) => sum + Math.min(...to.map((q) => dist(p, q))), 0) /
    Math.max(from.length, 1);
  return (mean(a, b) + mean(b, a)) / 2;
}

export interface RecognitionCandidate {
  text: string;
  /** 0..1, higher is better. */
  confidence: number;
}

function recognizeGlyph(
  strokes: InkStroke[],
  templates: Record<string, [number, number][][]>,
): RecognitionCandidate[] {
  const cloud = normalizeCloud(resampleCloud(strokes.map((s) => s.points)));
  // A bare narrow vertical stroke is I (templates carry serifs).
  const rawPoints = strokes.flatMap((s) => s.points);
  const rawW = Math.max(...rawPoints.map((p) => p.x)) - Math.min(...rawPoints.map((p) => p.x));
  const rawH = Math.max(...rawPoints.map((p) => p.y)) - Math.min(...rawPoints.map((p) => p.y));
  if (templates.I && rawH > 0 && rawW / rawH < 0.18) {
    return [
      { text: 'I', confidence: 0.95 },
      { text: '1', confidence: 0.6 },
      { text: 'L', confidence: 0.4 },
    ];
  }
  return Object.entries(templates)
    .map(([text, template]) => {
      const templateCloud = normalizeCloud(
        resampleCloud(template.map((stroke) => stroke.map(([x, y]) => ({ x, y })))),
      );
      const d = cloudDistance(cloud, templateCloud);
      return { text, confidence: clamp(1 - d * 2.2, 0, 1) };
    })
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5);
}

/** Ink to Math: ranked symbol candidates for the given strokes. */
export function recognizeMath(strokes: InkStroke[]): RecognitionCandidate[] {
  const digits = Object.fromEntries(Object.entries(GLYPHS).filter(([k]) => /[0-9]/.test(k)));
  return recognizeGlyph(strokes, { ...MATH_GLYPHS, ...digits });
}

/** Segment strokes into characters by horizontal gaps. */
export function segmentStrokes(strokes: InkStroke[]): InkStroke[][] {
  const sorted = [...strokes].sort((a, b) => strokeBounds(a).minX - strokeBounds(b).minX);
  const groups: InkStroke[][] = [];
  for (const stroke of sorted) {
    const bounds = strokeBounds(stroke);
    const last = groups[groups.length - 1];
    if (last) {
      const lastMaxX = Math.max(...last.map((s) => strokeBounds(s).maxX));
      const lastHeight = Math.max(
        ...last.map((s) => strokeBounds(s).maxY - strokeBounds(s).minY),
        1,
      );
      if (bounds.minX - lastMaxX < lastHeight * 0.45) {
        last.push(stroke);
        continue;
      }
    }
    groups.push([stroke]);
  }
  return groups;
}

/** Ink to Text: printed capitals/digits, one best char per segment. */
export function recognizeText(strokes: InkStroke[]): {
  text: string;
  characters: RecognitionCandidate[][];
} {
  const characters = segmentStrokes(strokes).map((group) => recognizeGlyph(group, GLYPHS));
  return { text: characters.map((c) => c[0]?.text ?? '').join(''), characters };
}
