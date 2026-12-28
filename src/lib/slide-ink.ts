import { makeSlideShape, type SlideShape } from './slide-model';

/** Draw ink engine (slice 11, §4). Pure geometry over ink shapes:
 * simplify, erase, lasso, recognise, replay. Points are slide inches. */

export interface InkPoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  t: number;
}

export type InkTool = 'pen' | 'highlighter' | 'pencil';
export type DrawTool = InkTool | 'stroke-eraser' | 'point-eraser' | 'lasso' | 'ruler' | 'freeform';

export interface PenPreset {
  id: string;
  label: string;
  tool: InkTool;
  color: string;
  widthPt: number;
  opacity: number;
}

export const PEN_PRESETS: PenPreset[] = [
  {
    id: 'pen-black',
    label: 'Pen · black',
    tool: 'pen',
    color: '#111111',
    widthPt: 2.25,
    opacity: 1,
  },
  { id: 'pen-blue', label: 'Pen · blue', tool: 'pen', color: '#2563eb', widthPt: 2.25, opacity: 1 },
  { id: 'pen-red', label: 'Pen · red', tool: 'pen', color: '#dc2626', widthPt: 2.25, opacity: 1 },
  { id: 'pen-thick', label: 'Pen · thick', tool: 'pen', color: '#111111', widthPt: 6, opacity: 1 },
  { id: 'pencil', label: 'Pencil', tool: 'pencil', color: '#6b7280', widthPt: 1.5, opacity: 0.85 },
  {
    id: 'hl-yellow',
    label: 'Highlighter · yellow',
    tool: 'highlighter',
    color: '#facc15',
    widthPt: 14,
    opacity: 0.45,
  },
  {
    id: 'hl-green',
    label: 'Highlighter · green',
    tool: 'highlighter',
    color: '#4ade80',
    widthPt: 14,
    opacity: 0.45,
  },
  {
    id: 'hl-pink',
    label: 'Highlighter · pink',
    tool: 'highlighter',
    color: '#f9a8d4',
    widthPt: 14,
    opacity: 0.45,
  },
];

export const INK_WIDTHS_PT = [0.75, 1.5, 2.25, 3.5, 6, 10, 14, 24];

export function inkBounds(points: InkPoint[]): { x: number; y: number; w: number; h: number } {
  if (!points.length) return { x: 0, y: 0, w: 0.1, h: 0.1 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(0.05, Math.max(...xs) - x), h: Math.max(0.05, Math.max(...ys) - y) };
}

/** Ramer–Douglas–Peucker simplification; keeps pressure/time of kept points. */
export function simplifyInk(points: InkPoint[], epsilonIn = 0.01): InkPoint[] {
  if (points.length <= 2) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    let far = -1;
    let farDist = epsilonIn;
    for (let i = a + 1; i < b; i++) {
      const d = pointSegmentDistance(points[i], points[a], points[b]);
      if (d > farDist) {
        farDist = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = true;
      stack.push([a, far], [far, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

export function pointSegmentDistance(p: InkPoint, a: InkPoint, b: InkPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function strokeLengthIn(points: InkPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return total;
}

export function makeInkShape(
  points: InkPoint[],
  pen: { tool: InkTool; color: string; widthPt: number; opacity: number },
  closed = false,
): SlideShape {
  const simplified = simplifyInk(points);
  const b = inkBounds(simplified);
  return makeSlideShape({
    kind: 'ink',
    name: pen.tool === 'highlighter' ? 'Highlight' : 'Ink',
    ...b,
    inkTool: pen.tool,
    inkWidthPt: pen.widthPt,
    inkPoints: simplified,
    inkClosed: closed,
    lineColor: pen.color,
    color: pen.color,
    opacity: pen.opacity,
    fill: 'transparent',
    fillType: 'none',
    lineCap: 'round',
    lineJoin: 'round',
  });
}

export function isInk(shape: SlideShape): boolean {
  return shape.kind === 'ink' && shape.inkPoints.length > 0;
}

/** Distance from a point to the nearest stroke segment, inches. */
export function inkHitDistance(shape: SlideShape, x: number, y: number): number {
  const probe = { x, y, pressure: 0.5, tiltX: 0, tiltY: 0, t: 0 };
  const pts = shape.inkPoints;
  if (pts.length === 1) return Math.hypot(x - pts[0].x, y - pts[0].y);
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < pts.length; i++)
    best = Math.min(best, pointSegmentDistance(probe, pts[i - 1], pts[i]));
  return best;
}

/** Stroke eraser: ids of ink shapes touched within radius. */
export function strokeEraseIds(
  shapes: SlideShape[],
  x: number,
  y: number,
  radiusIn = 0.15,
): string[] {
  return shapes.filter((s) => isInk(s) && inkHitDistance(s, x, y) <= radiusIn).map((s) => s.id);
}

/** Point eraser: remove points within radius, splitting the stroke into
 * the surviving runs (each a new ink shape, or [] when fully erased). */
export function pointErase(shape: SlideShape, x: number, y: number, radiusIn = 0.12): SlideShape[] {
  const runs: InkPoint[][] = [];
  let run: InkPoint[] = [];
  for (const p of shape.inkPoints) {
    if (Math.hypot(p.x - x, p.y - y) <= radiusIn) {
      if (run.length > 1) runs.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length > 1) runs.push(run);
  if (runs.length === 1 && runs[0].length === shape.inkPoints.length) return [shape];
  return runs.map((pts, i) => ({
    ...shape,
    id: i === 0 ? shape.id : `${shape.id}-${i}-${Math.random().toString(36).slice(2, 7)}`,
    ...inkBounds(pts),
    inkPoints: pts,
    inkClosed: false,
  }));
}

export function pointInPolygon(x: number, y: number, polygon: InkPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Lasso: ink shapes whose centre (or any point) falls inside the loop. */
export function lassoSelectIds(shapes: SlideShape[], loop: InkPoint[]): string[] {
  if (loop.length < 3) return [];
  return shapes
    .filter((s) => isInk(s) && s.inkPoints.some((p) => pointInPolygon(p.x, p.y, loop)))
    .map((s) => s.id);
}

export function moveInk(shape: SlideShape, dx: number, dy: number): SlideShape {
  const inkPoints = shape.inkPoints.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  return { ...shape, ...inkBounds(inkPoints), inkPoints };
}

export function resizeInk(shape: SlideShape, w: number, h: number): SlideShape {
  const b = inkBounds(shape.inkPoints);
  const sx = b.w > 0 ? w / b.w : 1;
  const sy = b.h > 0 ? h / b.h : 1;
  const inkPoints = shape.inkPoints.map((p) => ({
    ...p,
    x: b.x + (p.x - b.x) * sx,
    y: b.y + (p.y - b.y) * sy,
  }));
  return { ...shape, ...inkBounds(inkPoints), inkPoints };
}

export type RecognisedShape = 'line' | 'rect' | 'ellipse' | 'triangle';

/** Ink to Shape: classify a stroke. Open near-straight → line; closed
 * with 3 corners → triangle, 4 → rect, smooth closed → ellipse. */
export function recogniseInk(points: InkPoint[]): RecognisedShape | null {
  if (points.length < 2) return null;
  const b = inkBounds(points);
  const diag = Math.hypot(b.w, b.h);
  if (diag < 0.15) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const closed = Math.hypot(last.x - first.x, last.y - first.y) < diag * 0.25;
  if (!closed) {
    const straightness =
      strokeLengthIn(points) / Math.max(0.01, Math.hypot(last.x - first.x, last.y - first.y));
    return straightness < 1.15 ? 'line' : null;
  }
  // Count corners: direction changes > 50° on a coarse simplification.
  let coarse = simplifyInk(points, diag * 0.06);
  // Drop the near-duplicate closing point, then count corners wrapping.
  if (
    coarse.length > 2 &&
    Math.hypot(
      coarse[coarse.length - 1].x - coarse[0].x,
      coarse[coarse.length - 1].y - coarse[0].y,
    ) <
      diag * 0.1
  )
    coarse = coarse.slice(0, -1);
  let corners = 0;
  for (let i = 0; i < coarse.length; i++) {
    const prev = coarse[(i + coarse.length - 1) % coarse.length];
    const next = coarse[(i + 1) % coarse.length];
    const v1 = { x: coarse[i].x - prev.x, y: coarse[i].y - prev.y };
    const v2 = { x: next.x - coarse[i].x, y: next.y - coarse[i].y };
    const m1 = Math.hypot(v1.x, v1.y);
    const m2 = Math.hypot(v2.x, v2.y);
    if (m1 === 0 || m2 === 0) continue;
    const cos = (v1.x * v2.x + v1.y * v2.y) / (m1 * m2);
    if (cos < 0.64) corners++;
  }
  if (corners === 3) return 'triangle';
  if (corners >= 4) return 'rect';
  return 'ellipse';
}

/** Replace an ink stroke with the recognised geometric shape (or a
 * closed/open freeform when unrecognised and `freeform` is set). */
export function inkToShape(shape: SlideShape, freeform = false): SlideShape | null {
  const kind = recogniseInk(shape.inkPoints);
  if (!kind && !freeform) return null;
  const b = inkBounds(shape.inkPoints);
  if (!kind)
    return {
      ...shape,
      name: 'Freeform',
      inkClosed: shape.inkClosed || isClosedStroke(shape.inkPoints),
    };
  const first = shape.inkPoints[0];
  const last = shape.inkPoints[shape.inkPoints.length - 1];
  return makeSlideShape({
    kind,
    name: kind === 'line' ? 'Line' : kind[0].toUpperCase() + kind.slice(1),
    x: kind === 'line' ? Math.min(first.x, last.x) : b.x,
    y: kind === 'line' ? Math.min(first.y, last.y) : b.y,
    w: kind === 'line' ? Math.max(0.05, Math.abs(last.x - first.x)) : b.w,
    h: kind === 'line' ? Math.max(0.05, Math.abs(last.y - first.y)) : b.h,
    flipH: kind === 'line' && last.x < first.x,
    flipV: kind === 'line' && last.y < first.y,
    lineColor: shape.lineColor,
    color: shape.color,
    lineWidth: shape.inkWidthPt,
    opacity: shape.opacity,
    fill: 'transparent',
    fillType: 'none',
  });
}

export function isClosedStroke(points: InkPoint[]): boolean {
  if (points.length < 3) return false;
  const b = inkBounds(points);
  const first = points[0];
  const last = points[points.length - 1];
  return Math.hypot(last.x - first.x, last.y - first.y) < Math.hypot(b.w, b.h) * 0.2;
}

/** Ink Replay timeline: total duration and the points visible at a time. */
export function replayDurationMs(shapes: SlideShape[]): number {
  return shapes.filter(isInk).reduce((max, s) => Math.max(max, ...s.inkPoints.map((p) => p.t)), 0);
}

export function replayPointsAt(shape: SlideShape, atMs: number): InkPoint[] {
  return shape.inkPoints.filter((p) => p.t <= atMs);
}

/** Ruler: snap a drawn line to 15° increments; report angle + length. */
export function rulerSnap(
  from: InkPoint,
  to: InkPoint,
): { end: InkPoint; angleDeg: number; lengthIn: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthIn = Math.hypot(dx, dy);
  const snapped = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
  return {
    end: {
      ...to,
      x: from.x + lengthIn * Math.cos(snapped),
      y: from.y + lengthIn * Math.sin(snapped),
    },
    angleDeg: Math.round(((snapped * 180) / Math.PI + 360) % 360),
    lengthIn: Math.round(lengthIn * 100) / 100,
  };
}

/** Pressure-varying stroke width at a point, pt. Mouse (0.5) = nominal. */
export function inkWidthAt(shape: SlideShape, point: InkPoint): number {
  if (shape.inkTool === 'highlighter') return shape.inkWidthPt;
  return Math.max(0.25, shape.inkWidthPt * (0.4 + point.pressure * 1.2));
}
