/**
 * Word Draw tab engine (parity §4): drawing-canvas model (ink strokes
 * with pressure + timing), pen kinds and custom pen sets, erasers
 * (stroke/point/segment), lasso selection, ink formatting, Ink to
 * Shape classification, Ink to Math / Ink to Text template
 * recognition, ink replay, ruler snapping, InkML round-trip and
 * deterministic SVG rendering. Pure — shared by the Draw bar, the
 * drawing node view and the server document.draw.* procedures
 * (auto-MCP; recognition runs server-side). Contract:
 * .agents/notes/requirements/document-draw.md.
 */

export const PEN_KINDS = ['ballpoint', 'pencil', 'highlighter', 'brush', 'markup'] as const;
export type PenKind = (typeof PEN_KINDS)[number];
export const INK_EFFECTS = ['none', 'glow', 'shadow', 'soft'] as const;
export type InkEffect = (typeof INK_EFFECTS)[number];
export const DRAWING_WRAPS = ['inline', 'square', 'tight', 'behind', 'front'] as const;
export type DrawingWrap = (typeof DRAWING_WRAPS)[number];
export const ERASER_MODES = ['stroke', 'point', 'segment'] as const;
export type EraserMode = (typeof ERASER_MODES)[number];

export interface InkPoint {
  /** mm from canvas top-left. */
  x: number;
  y: number;
  /** 0..1; mouse/touch report 0.5, stylus reports real pressure. */
  pressure: number;
  /** ms from stroke start (replay). */
  t: number;
}

export interface InkStroke {
  id: string;
  pen: PenKind;
  colour: string;
  widthMm: number;
  opacity: number;
  effect: InkEffect;
  points: InkPoint[];
}

export interface DocumentDrawing {
  widthCm: number;
  heightCm: number;
  strokes: InkStroke[];
  wrap: DrawingWrap;
  align: 'left' | 'centre' | 'right';
  rotation: number;
  /** Canvas fill; 'transparent' for ink-over-text annotation. */
  background: string;
  altText: string;
  /** Ink annotations over text (markup/highlighter layer). */
  annotation: boolean;
}

export interface PenDefinition {
  id: string;
  name: string;
  pen: PenKind;
  colour: string;
  widthMm: number;
  opacity: number;
}

export const BUILTIN_PENS: PenDefinition[] = [
  {
    id: 'ballpoint-black',
    name: 'Ballpoint',
    pen: 'ballpoint',
    colour: '#1a1a2e',
    widthMm: 0.5,
    opacity: 1,
  },
  {
    id: 'ballpoint-blue',
    name: 'Ballpoint blue',
    pen: 'ballpoint',
    colour: '#2456c8',
    widthMm: 0.5,
    opacity: 1,
  },
  { id: 'pencil', name: 'Pencil', pen: 'pencil', colour: '#4a4a4a', widthMm: 0.7, opacity: 0.85 },
  {
    id: 'highlighter-yellow',
    name: 'Highlighter',
    pen: 'highlighter',
    colour: '#ffe600',
    widthMm: 4,
    opacity: 0.45,
  },
  {
    id: 'highlighter-green',
    name: 'Highlighter green',
    pen: 'highlighter',
    colour: '#7dff8a',
    widthMm: 4,
    opacity: 0.45,
  },
  { id: 'brush', name: 'Brush', pen: 'brush', colour: '#222222', widthMm: 1.6, opacity: 1 },
  { id: 'brush-red', name: 'Brush red', pen: 'brush', colour: '#c0272d', widthMm: 1.6, opacity: 1 },
  {
    id: 'markup',
    name: 'Markup pen',
    pen: 'markup',
    colour: '#e81123',
    widthMm: 0.8,
    opacity: 0.9,
  },
];

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const str = (value: unknown, fallback: string, max = 200) =>
  typeof value === 'string' && value.trim() ? value.slice(0, max) : fallback;
const colour = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
const oneOf = <T extends string>(value: unknown, list: readonly T[], fallback: T): T =>
  typeof value === 'string' && (list as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

export function normalizeInkPoint(raw: unknown): InkPoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const x = Number(p.x);
  const y = Number(p.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: clamp(x, -100, 500),
    y: clamp(y, -100, 500),
    pressure: clamp(Number(p.pressure ?? 0.5), 0.05, 1),
    t: clamp(Number(p.t ?? 0), 0, 3_600_000),
  };
}

export function normalizeInkStroke(raw: unknown, index = 0): InkStroke | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const points = (Array.isArray(s.points) ? s.points : [])
    .slice(0, 2000)
    .map(normalizeInkPoint)
    .filter((p): p is InkPoint => p !== null);
  if (points.length === 0) return null;
  return {
    id: str(s.id, `stroke-${index + 1}`, 80),
    pen: oneOf(s.pen, PEN_KINDS, 'ballpoint'),
    colour: colour(s.colour, '#1a1a2e'),
    widthMm: clamp(Number(s.widthMm ?? 0.5), 0.1, 20),
    opacity: clamp(Number(s.opacity ?? 1), 0.05, 1),
    effect: oneOf(s.effect, INK_EFFECTS, 'none'),
    points,
  };
}

export function defaultDocumentDrawing(): DocumentDrawing {
  return {
    widthCm: 15,
    heightCm: 8,
    strokes: [],
    wrap: 'inline',
    align: 'centre',
    rotation: 0,
    background: '#ffffff',
    altText: '',
    annotation: false,
  };
}

export function normalizeDocumentDrawing(raw: unknown): DocumentDrawing {
  const base = defaultDocumentDrawing();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const strokes = (Array.isArray(d.strokes) ? d.strokes : [])
    .slice(0, 500)
    .map((s, i) => normalizeInkStroke(s, i))
    .filter((s): s is InkStroke => s !== null)
    .map((s) => {
      let id = s.id;
      while (seen.has(id)) id = `${id}-2`;
      seen.add(id);
      return { ...s, id };
    });
  return {
    widthCm: clamp(Number(d.widthCm ?? base.widthCm), 1, 40),
    heightCm: clamp(Number(d.heightCm ?? base.heightCm), 1, 40),
    strokes,
    wrap: oneOf(d.wrap, DRAWING_WRAPS, 'inline'),
    align: oneOf(d.align, ['left', 'centre', 'right'] as const, 'centre'),
    rotation: clamp(Number(d.rotation ?? 0), -360, 360),
    background:
      d.background === 'transparent' ? 'transparent' : colour(d.background, base.background),
    altText: str(d.altText, '', 500),
    annotation: d.annotation === true,
  };
}

export function normalizePenSet(raw: unknown): PenDefinition[] {
  if (!Array.isArray(raw)) return [...BUILTIN_PENS];
  const pens = raw
    .slice(0, 24)
    .map((entry, i): PenDefinition | null => {
      if (!entry || typeof entry !== 'object') return null;
      const p = entry as Record<string, unknown>;
      return {
        id: str(p.id, `pen-${i + 1}`, 80),
        name: str(p.name, `Pen ${i + 1}`, 60),
        pen: oneOf(p.pen, PEN_KINDS, 'ballpoint'),
        colour: colour(p.colour, '#1a1a2e'),
        widthMm: clamp(Number(p.widthMm ?? 0.5), 0.1, 20),
        opacity: clamp(Number(p.opacity ?? 1), 0.05, 1),
      };
    })
    .filter((p): p is PenDefinition => p !== null);
  return pens.length > 0 ? pens : [...BUILTIN_PENS];
}

/** Add a custom pen (unique id) / remove one (never below one pen). */
export function addPen(pens: PenDefinition[], pen: Omit<PenDefinition, 'id'>): PenDefinition[] {
  const base = pen.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'pen';
  let id = base;
  let n = 2;
  while (pens.some((p) => p.id === id)) id = `${base}-${n++}`;
  return normalizePenSet([...pens, { ...pen, id }]);
}
export function removePen(pens: PenDefinition[], id: string): PenDefinition[] {
  return pens.length <= 1 ? pens : pens.filter((p) => p.id !== id);
}

// --- geometry helpers -------------------------------------------------

export interface InkBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export function strokeBounds(stroke: InkStroke): InkBounds {
  const xs = stroke.points.map((p) => p.x);
  const ys = stroke.points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
function segmentDistance(p: { x: number; y: number }, a: InkPoint, b: InkPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

// --- erasers ----------------------------------------------------------

function splitStroke(stroke: InkStroke, keep: boolean[]): InkStroke[] {
  const out: InkStroke[] = [];
  let run: InkPoint[] = [];
  const flush = () => {
    if (run.length > 0) out.push({ ...stroke, id: `${stroke.id}-${out.length + 1}`, points: run });
    run = [];
  };
  stroke.points.forEach((point, i) => {
    if (keep[i]) run.push(point);
    else flush();
  });
  flush();
  return out;
}

/**
 * Erase at a canvas point. Stroke: whole stroke goes when touched.
 * Point: points inside the radius go (stroke splits). Segment:
 * segments crossing the radius go (stroke splits at segment ends).
 */
export function eraseInk(
  drawing: DocumentDrawing,
  mode: EraserMode,
  at: { x: number; y: number },
  radiusMm = 3,
): DocumentDrawing {
  const strokes: InkStroke[] = [];
  for (const stroke of drawing.strokes) {
    if (mode === 'stroke') {
      const touched =
        stroke.points.some((p) => dist(p, at) <= radiusMm) ||
        stroke.points.some(
          (p, i) => i > 0 && segmentDistance(at, stroke.points[i - 1]!, p) <= radiusMm,
        );
      if (!touched) strokes.push(stroke);
    } else if (mode === 'point') {
      strokes.push(
        ...splitStroke(
          stroke,
          stroke.points.map((p) => dist(p, at) > radiusMm),
        ),
      );
    } else {
      const keep = stroke.points.map((p, i) => {
        const prev = stroke.points[i - 1];
        const next = stroke.points[i + 1];
        const segHit = (a?: InkPoint, b?: InkPoint) =>
          a && b ? segmentDistance(at, a, b) <= radiusMm : false;
        return !segHit(prev, p) && !segHit(p, next);
      });
      strokes.push(...splitStroke(stroke, keep));
    }
  }
  return normalizeDocumentDrawing({ ...drawing, strokes });
}

/** Lasso select: ids of strokes with any point inside the polygon. */
export function lassoSelect(
  drawing: DocumentDrawing,
  polygon: { x: number; y: number }[],
): string[] {
  if (polygon.length < 3) return [];
  const inside = (p: { x: number; y: number }) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i]!;
      const b = polygon[j]!;
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
        hit = !hit;
      }
    }
    return hit;
  };
  return drawing.strokes.filter((s) => s.points.some(inside)).map((s) => s.id);
}

/** Format ink: apply colour/width/opacity/effect to selected (or all). */
export function formatInk(
  drawing: DocumentDrawing,
  ids: string[] | null,
  patch: Partial<Pick<InkStroke, 'colour' | 'widthMm' | 'opacity' | 'effect' | 'pen'>>,
): DocumentDrawing {
  return normalizeDocumentDrawing({
    ...drawing,
    strokes: drawing.strokes.map((s) =>
      ids === null || ids.includes(s.id) ? { ...s, ...patch } : s,
    ),
  });
}

/** Move selected strokes by a delta (select-mode drag / align group). */
export function moveInk(
  drawing: DocumentDrawing,
  ids: string[],
  dxMm: number,
  dyMm: number,
): DocumentDrawing {
  return normalizeDocumentDrawing({
    ...drawing,
    strokes: drawing.strokes.map((s) =>
      ids.includes(s.id)
        ? { ...s, points: s.points.map((p) => ({ ...p, x: p.x + dxMm, y: p.y + dyMm })) }
        : s,
    ),
  });
}

/** Ruler: project points onto the ruler line through the first point. */
export function snapToRuler(points: InkPoint[], angleDeg: number): InkPoint[] {
  if (points.length === 0) return points;
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const origin = points[0]!;
  return points.map((p) => {
    const along = (p.x - origin.x) * ux + (p.y - origin.y) * uy;
    return { ...p, x: origin.x + along * ux, y: origin.y + along * uy };
  });
}

/** Ink replay: the drawing as it looked `atMs` into the recording. */
export function replayStrokes(drawing: DocumentDrawing, atMs: number): DocumentDrawing {
  let offset = 0;
  const strokes: InkStroke[] = [];
  for (const stroke of drawing.strokes) {
    const duration = stroke.points[stroke.points.length - 1]?.t ?? 0;
    if (atMs >= offset + duration) {
      strokes.push(stroke);
    } else if (atMs > offset) {
      const points = stroke.points.filter((p) => offset + p.t <= atMs);
      if (points.length > 0) strokes.push({ ...stroke, points });
      break;
    } else break;
    offset += duration + 150;
  }
  return { ...drawing, strokes };
}
export function replayDurationMs(drawing: DocumentDrawing): number {
  return drawing.strokes.reduce((sum, s) => sum + (s.points[s.points.length - 1]?.t ?? 0) + 150, 0);
}

// --- Ink to Shape -----------------------------------------------------

function simplify(points: InkPoint[], epsilon: number): InkPoint[] {
  if (points.length <= 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return points;
  let maxDist = 0;
  let index = 0;
  points.forEach((p, i) => {
    const d = segmentDistance(p, first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  });
  if (maxDist <= epsilon) return [first, last];
  return [
    ...simplify(points.slice(0, index + 1), epsilon).slice(0, -1),
    ...simplify(points.slice(index), epsilon),
  ];
}

export type InkShapeKind =
  'line' | 'rectangle' | 'oval' | 'triangle' | 'diamond' | 'pentagon' | 'curve';
export interface InkShapeResult {
  shape: InkShapeKind;
  bounds: InkBounds;
  /** Idealised outline points replacing the selected strokes. */
  points: { x: number; y: number }[];
}

/** Classify selected ink as a shape and idealise its outline. */
export function inkToShape(strokes: InkStroke[]): InkShapeResult | null {
  const points = strokes.flatMap((s) => s.points);
  if (points.length < 2) return null;
  const bounds = {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxY - bounds.minY;
  const diag = Math.hypot(w, h) || 1;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  const closed = dist(first, last) < diag * 0.3;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  if (!closed) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const point = points[i];
      if (prev && point) length += dist(prev, point);
    }
    const straight = length / (dist(first, last) || 1) < 1.2;
    return straight
      ? { shape: 'line', bounds, points: [first, last] }
      : {
          shape: 'curve',
          bounds,
          points: simplify(points, diag * 0.03).map(({ x, y }) => ({ x, y })),
        };
  }
  const corners = simplify(points, diag * 0.06);
  const vertices = corners.length - 1; // last repeats first when closed
  if (vertices <= 3) {
    return {
      shape: 'triangle',
      bounds,
      points: [
        { x: cx, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.maxY },
        { x: cx, y: bounds.minY },
      ],
    };
  }
  if (vertices === 4) {
    // Diamond when vertices sit near edge midpoints, else rectangle.
    const nearMid = corners
      .slice(0, 4)
      .filter((p) => Math.abs(p.x - cx) < w * 0.22 || Math.abs(p.y - cy) < h * 0.22).length;
    if (nearMid >= 3) {
      return {
        shape: 'diamond',
        bounds,
        points: [
          { x: cx, y: bounds.minY },
          { x: bounds.maxX, y: cy },
          { x: cx, y: bounds.maxY },
          { x: bounds.minX, y: cy },
          { x: cx, y: bounds.minY },
        ],
      };
    }
    return {
      shape: 'rectangle',
      bounds,
      points: [
        { x: bounds.minX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.minY },
      ],
    };
  }
  if (vertices === 5) {
    const pts = Array.from({ length: 6 }, (_, i) => {
      const a = -Math.PI / 2 + (i % 5) * ((2 * Math.PI) / 5);
      return { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) };
    });
    return { shape: 'pentagon', bounds, points: pts };
  }
  const pts = Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * 2 * Math.PI;
    return { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) };
  });
  return { shape: 'oval', bounds, points: pts };
}

/** Replace selected strokes with the idealised shape outline. */
export function applyInkToShape(drawing: DocumentDrawing, ids: string[]): DocumentDrawing {
  const selected = drawing.strokes.filter((s) => ids.includes(s.id));
  const result = inkToShape(selected);
  if (!result || selected.length === 0) return drawing;
  const template = selected[0]!;
  const replacement: InkStroke = {
    ...template,
    id: `${template.id}-shape`,
    points: result.points.map((p, i) => ({ ...p, pressure: 0.5, t: i * 16 })),
  };
  const rest = drawing.strokes.filter((s) => !ids.includes(s.id));
  return normalizeDocumentDrawing({ ...drawing, strokes: [...rest, replacement] });
}

// --- SVG rendering ----------------------------------------------------

const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Pressure response per pen kind: brush strong, ballpoint light. */
export function pressureWidthFactor(pen: PenKind, pressure: number): number {
  if (pen === 'brush') return 0.25 + pressure * 1.5;
  if (pen === 'ballpoint' || pen === 'markup') return 0.8 + pressure * 0.4;
  if (pen === 'pencil') return 0.7 + pressure * 0.6;
  return 1;
}

function strokeSvg(stroke: InkStroke): string {
  const blend =
    stroke.pen === 'highlighter' || stroke.pen === 'markup' ? ';mix-blend-mode:multiply' : '';
  const filter =
    stroke.effect === 'glow'
      ? `;filter:drop-shadow(0 0 1.2mm ${stroke.colour})`
      : stroke.effect === 'shadow'
        ? ';filter:drop-shadow(0.6mm 0.6mm 0.4mm rgba(0,0,0,0.45))'
        : stroke.effect === 'soft'
          ? ';filter:blur(0.35mm)'
          : '';
  const dash = stroke.pen === 'pencil' ? ' stroke-dasharray="0.7 0.25"' : '';
  const opacity = stroke.pen === 'pencil' ? stroke.opacity * 0.8 : stroke.opacity;
  const points = stroke.points.filter(
    (_, i) =>
      i % Math.max(1, Math.floor(stroke.points.length / 400)) === 0 ||
      i === stroke.points.length - 1,
  );
  if (points.length === 1) {
    const p = points[0]!;
    const r = (stroke.widthMm * pressureWidthFactor(stroke.pen, p.pressure)) / 2;
    return `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="${r.toFixed(2)}" fill="${stroke.colour}" opacity="${opacity}" style="mix-blend-mode:${blend ? 'multiply' : 'normal'}${filter}"/>`;
  }
  const segments: string[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const width = stroke.widthMm * pressureWidthFactor(stroke.pen, (a.pressure + b.pressure) / 2);
    segments.push(
      `<path d="M${a.x.toFixed(2)} ${a.y.toFixed(2)} L${b.x.toFixed(2)} ${b.y.toFixed(2)}" stroke="${stroke.colour}" stroke-width="${width.toFixed(2)}" stroke-linecap="round" fill="none" opacity="${opacity}"${dash} style="${blend.slice(1)}${filter}"/>`,
    );
  }
  return segments.join('');
}

export function drawingSvg(drawing: DocumentDrawing): string {
  const w = drawing.widthCm * 10;
  const h = drawing.heightCm * 10;
  const background =
    drawing.background === 'transparent'
      ? ''
      : `<rect width="${w}" height="${h}" fill="${drawing.background}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ` +
    `width="${drawing.widthCm}cm" height="${drawing.heightCm}cm" role="img" ` +
    `aria-label="${esc(drawing.altText || 'Drawing')}">${background}` +
    drawing.strokes.map(strokeSvg).join('') +
    '</svg>'
  );
}

/** Floating-object box style: size, align, rotation, wrap float. */
export function drawingBoxStyle(drawing: DocumentDrawing): string {
  const margin =
    drawing.align === 'left'
      ? 'margin:0.2cm auto 0.2cm 0'
      : drawing.align === 'right'
        ? 'margin:0.2cm 0 0.2cm auto'
        : 'margin:0.2cm auto';
  const float =
    drawing.wrap === 'square' || drawing.wrap === 'tight'
      ? `float:${drawing.align === 'right' ? 'right' : 'left'};margin:0.2cm;`
      : '';
  const rotate = drawing.rotation ? `transform:rotate(${drawing.rotation}deg);` : '';
  return `width:${drawing.widthCm}cm;height:${drawing.heightCm}cm;${margin};${float}${rotate}`;
}

// --- InkML round-trip (docx ink interchange) --------------------------

export function drawingToInkMl(drawing: DocumentDrawing): string {
  const traces = drawing.strokes
    .map((stroke) => {
      const meta = esc(
        JSON.stringify({
          pen: stroke.pen,
          colour: stroke.colour,
          widthMm: stroke.widthMm,
          opacity: stroke.opacity,
          effect: stroke.effect,
        }),
      );
      const points = stroke.points
        .map(
          (p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.pressure.toFixed(2)} ${Math.round(p.t)}`,
        )
        .join(', ');
      return `  <trace id="${esc(stroke.id)}"><annotation type="dockflow">${meta}</annotation>${points}</trace>`;
    })
    .join('\n');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<ink xmlns="http://www.w3.org/2003/InkML">\n' +
    '  <traceFormat><channel name="X" type="decimal"/><channel name="Y" type="decimal"/>' +
    '<channel name="F" type="decimal"/><channel name="T" type="integer"/></traceFormat>\n' +
    `  <annotation type="dockflow-drawing">${esc(
      JSON.stringify({
        widthCm: drawing.widthCm,
        heightCm: drawing.heightCm,
        wrap: drawing.wrap,
        align: drawing.align,
        rotation: drawing.rotation,
        background: drawing.background,
        altText: drawing.altText,
        annotation: drawing.annotation,
      }),
    )}</annotation>\n${traces}\n</ink>\n`
  );
}

const unesc = (value: string) =>
  value
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

/** Parse InkML (ours round-trips fully; foreign traces import as ink). */
export function parseInkMl(xml: string): DocumentDrawing {
  const drawingMeta = /<annotation type="dockflow-drawing">([\s\S]*?)<\/annotation>/.exec(xml);
  let base: Record<string, unknown> = {};
  if (drawingMeta) {
    try {
      base = JSON.parse(unesc(drawingMeta[1] ?? '')) as Record<string, unknown>;
    } catch {
      // Foreign/corrupt drawing metadata: strokes below still import as ink.
      base = {};
    }
  }
  const strokes: unknown[] = [];
  for (const match of xml.matchAll(/<trace(?:\s[^>]*)?>([\s\S]*?)<\/trace>/g)) {
    const body = match[1] ?? '';
    const metaMatch = /<annotation type="dockflow">([\s\S]*?)<\/annotation>/.exec(body);
    let meta: Record<string, unknown> = {};
    if (metaMatch) {
      try {
        meta = JSON.parse(unesc(metaMatch[1] ?? '')) as Record<string, unknown>;
      } catch {
        // Foreign/corrupt trace metadata: the trace points still import.
        meta = {};
      }
    }
    const points = body
      .replace(/<annotation[\s\S]*?<\/annotation>/g, '')
      .split(',')
      .map((chunk) => chunk.trim().split(/\s+/).map(Number))
      .filter((nums) => nums.length >= 2 && nums.every((n) => Number.isFinite(n)))
      .map(([x, y, pressure, t]) => ({ x, y, pressure: pressure ?? 0.5, t: t ?? 0 }));
    if (points.length > 0) strokes.push({ ...meta, points });
  }
  return normalizeDocumentDrawing({ ...base, strokes });
}

/** Typst box fallback: real ink curves placed in a sized box. */
export function drawingTypst(drawing: DocumentDrawing): string {
  const curves = drawing.strokes
    .map((stroke) => {
      const step = Math.max(1, Math.floor(stroke.points.length / 80));
      const points = stroke.points.filter(
        (_, i) => i % step === 0 || i === stroke.points.length - 1,
      );
      if (points.length === 0) return '';
      const moves = points
        .map(
          (p, i) =>
            `curve.${i === 0 ? 'move' : 'line'}((${p.x.toFixed(1)}mm, ${p.y.toFixed(1)}mm))`,
        )
        .join(', ');
      return `#place(dx: 0pt, dy: 0pt)[#curve(stroke: ${stroke.widthMm}mm + rgb("${stroke.colour}"), ${moves})]`;
    })
    .filter(Boolean)
    .join('\n');
  const fill = drawing.background === 'transparent' ? '' : `, fill: rgb("${drawing.background}")`;
  return `#box(width: ${drawing.widthCm}cm, height: ${drawing.heightCm}cm${fill})[\n${curves}\n]`;
}
