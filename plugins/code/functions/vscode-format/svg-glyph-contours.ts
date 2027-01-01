/**
 * SVG icon → font glyph contours (PLAN 29, decision D2): the
 * geometry half of SVG→WOFF product-icon export, no dependency.
 * Supports the shapes icon SVGs actually use — paths (all command
 * forms, curves/arcs flattened), rect/circle/ellipse/line/
 * polyline/polygon, nested `<g>` transforms and inherited
 * fill/stroke, stroke-to-outline conversion with caps/joins, and
 * fill-rule holes via contour nesting. Anything a single-colour
 * glyph cannot express (gradients, text, images, `<use>`, dashes,
 * clips) returns a named error so export stays honest instead of
 * silently dropping art. Coordinates come out in font units
 * (1000/em, y up, baseline at the viewBox bottom).
 * Contract: .agents/requirements/vscode-format-extended.md §2
 */
export interface GlyphPoint {
  x: number;
  y: number;
}

export type SvgGlyphResult = { contours: GlyphPoint[][]; advanceWidth: number } | { error: string };

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function apply(m: Matrix, p: GlyphPoint): GlyphPoint {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] };
}

function numbers(text: string): number[] {
  return (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
}

function parseTransform(text: string | undefined): Matrix {
  if (!text) return IDENTITY;
  let result = IDENTITY;
  for (const match of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const args = numbers(match[2] ?? '');
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = args;
    let m: Matrix = IDENTITY;
    if (match[1] === 'matrix') m = [a, b, c, d, e, f];
    else if (match[1] === 'translate') m = [1, 0, 0, 1, a, b];
    else if (match[1] === 'scale') m = [a, 0, 0, args.length > 1 ? b : a, 0, 0];
    else if (match[1] === 'rotate') {
      const rad = (a * Math.PI) / 180;
      const rot: Matrix = [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0];
      m = args.length > 2 ? multiply(multiply([1, 0, 0, 1, b, c], rot), [1, 0, 0, 1, -b, -c]) : rot;
    } else if (match[1] === 'skewX') m = [1, 0, Math.tan((a * Math.PI) / 180), 1, 0, 0];
    else if (match[1] === 'skewY') m = [1, Math.tan((a * Math.PI) / 180), 0, 1, 0, 0];
    result = multiply(result, m);
  }
  return result;
}

interface Paint {
  fill: string;
  stroke: string;
  strokeWidth: number;
  lineCap: string;
  lineJoin: string;
  fillRule: string;
}

const DEFAULT_PAINT: Paint = {
  fill: '#000',
  stroke: 'none',
  strokeWidth: 1,
  lineCap: 'butt',
  lineJoin: 'miter',
  fillRule: 'nonzero',
};

function attrsOf(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w-]+)\s*=\s*"([^"]*)"|([\w-]+)\s*=\s*'([^']*)'/g)) {
    const name = match[1] ?? match[3] ?? '';
    attrs[name] = match[2] ?? match[4] ?? '';
  }
  const style = attrs.style;
  if (style) {
    for (const part of style.split(';')) {
      const [key, value] = part.split(':').map((s) => s.trim());
      if (key && value && !(key in attrs)) attrs[key] = value;
    }
  }
  return attrs;
}

function paintOf(attrs: Record<string, string>, parent: Paint): Paint {
  return {
    fill: attrs.fill ?? parent.fill,
    stroke: attrs.stroke ?? parent.stroke,
    strokeWidth: attrs['stroke-width'] ? Number(attrs['stroke-width']) : parent.strokeWidth,
    lineCap: attrs['stroke-linecap'] ?? parent.lineCap,
    lineJoin: attrs['stroke-linejoin'] ?? parent.lineJoin,
    fillRule: attrs['fill-rule'] ?? parent.fillRule,
  };
}

/** One subpath: points in order, closed flag. */
interface Subpath {
  points: GlyphPoint[];
  closed: boolean;
}

function flattenCubic(
  p0: GlyphPoint,
  p1: GlyphPoint,
  p2: GlyphPoint,
  p3: GlyphPoint,
  out: GlyphPoint[],
) {
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
}

function flattenQuad(p0: GlyphPoint, p1: GlyphPoint, p2: GlyphPoint, out: GlyphPoint[]) {
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
}

function flattenArc(
  from: GlyphPoint,
  rxIn: number,
  ryIn: number,
  rotation: number,
  largeArc: boolean,
  sweep: boolean,
  to: GlyphPoint,
  out: GlyphPoint[],
) {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0 || (from.x === to.x && from.y === to.y)) {
    out.push({ ...to });
    return;
  }
  const phi = (rotation * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx = (from.x - to.x) / 2;
  const dy = (from.y - to.y) / 2;
  const x1 = cosPhi * dx + sinPhi * dy;
  const y1 = -sinPhi * dx + cosPhi * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const sign = largeArc === sweep ? -1 : 1;
  const numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const factor = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cx1 = (factor * rx * y1) / ry;
  const cy1 = (-factor * ry * x1) / rx;
  const cx = cosPhi * cx1 - sinPhi * cy1 + (from.x + to.x) / 2;
  const cy = sinPhi * cx1 + cosPhi * cy1 + (from.y + to.y) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
    const a = Math.acos(Math.min(1, Math.max(-1, dot)));
    return ux * vy - uy * vx < 0 ? -a : a;
  };
  const start = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const steps = Math.max(8, Math.ceil(Math.abs(delta) / (Math.PI / 16)));
  for (let i = 1; i <= steps; i++) {
    const t = start + (delta * i) / steps;
    const ex = rx * Math.cos(t);
    const ey = ry * Math.sin(t);
    out.push({ x: cosPhi * ex - sinPhi * ey + cx, y: sinPhi * ex + cosPhi * ey + cy });
  }
}

function parsePath(d: string): Subpath[] {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const subpaths: Subpath[] = [];
  let current: Subpath | null = null;
  let pos: GlyphPoint = { x: 0, y: 0 };
  let start: GlyphPoint = { x: 0, y: 0 };
  let command = '';
  let lastCubicControl: GlyphPoint | null = null;
  let lastQuadControl: GlyphPoint | null = null;
  let i = 0;
  const next = () => Number(tokens[i++]);
  const hasNumber = () => i < tokens.length && !/^[A-Za-z]$/.test(tokens[i] ?? '');
  const ensure = () => {
    if (!current) {
      current = { points: [{ ...pos }], closed: false };
      subpaths.push(current);
    }
    return current;
  };
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i] ?? '')) command = tokens[i++] ?? '';
    const relative = command === command.toLowerCase();
    const cmd = command.toUpperCase();
    if (cmd === 'Z') {
      if (current) {
        current.closed = true;
        current = null;
      }
      pos = { ...start };
      command = '';
      continue;
    }
    if (!hasNumber()) break;
    if (cmd === 'M') {
      const x = next();
      const y = next();
      pos = relative ? { x: pos.x + x, y: pos.y + y } : { x, y };
      start = { ...pos };
      current = { points: [{ ...pos }], closed: false };
      subpaths.push(current);
      command = relative ? 'l' : 'L';
    } else if (cmd === 'L') {
      const x = next();
      const y = next();
      pos = relative ? { x: pos.x + x, y: pos.y + y } : { x, y };
      ensure().points.push({ ...pos });
    } else if (cmd === 'H') {
      const x = next();
      pos = { x: relative ? pos.x + x : x, y: pos.y };
      ensure().points.push({ ...pos });
    } else if (cmd === 'V') {
      const y = next();
      pos = { x: pos.x, y: relative ? pos.y + y : y };
      ensure().points.push({ ...pos });
    } else if (cmd === 'C' || cmd === 'S') {
      const c1: GlyphPoint =
        cmd === 'C'
          ? (() => {
              const x = next();
              const y = next();
              return relative ? { x: pos.x + x, y: pos.y + y } : { x, y };
            })()
          : lastCubicControl
            ? { x: 2 * pos.x - lastCubicControl.x, y: 2 * pos.y - lastCubicControl.y }
            : { ...pos };
      const x2 = next();
      const y2 = next();
      const c2 = relative ? { x: pos.x + x2, y: pos.y + y2 } : { x: x2, y: y2 };
      const x = next();
      const y = next();
      const end = relative ? { x: pos.x + x, y: pos.y + y } : { x, y };
      flattenCubic(pos, c1, c2, end, ensure().points);
      lastCubicControl = c2;
      pos = end;
    } else if (cmd === 'Q' || cmd === 'T') {
      const c: GlyphPoint =
        cmd === 'Q'
          ? (() => {
              const x = next();
              const y = next();
              return relative ? { x: pos.x + x, y: pos.y + y } : { x, y };
            })()
          : lastQuadControl
            ? { x: 2 * pos.x - lastQuadControl.x, y: 2 * pos.y - lastQuadControl.y }
            : { ...pos };
      const x = next();
      const y = next();
      const end = relative ? { x: pos.x + x, y: pos.y + y } : { x, y };
      flattenQuad(pos, c, end, ensure().points);
      lastQuadControl = c;
      pos = end;
    } else if (cmd === 'A') {
      const rx = next();
      const ry = next();
      const rotation = next();
      const largeArc = next() !== 0;
      const sweep = next() !== 0;
      const x = next();
      const y = next();
      const end = relative ? { x: pos.x + x, y: pos.y + y } : { x, y };
      flattenArc(pos, rx, ry, rotation, largeArc, sweep, end, ensure().points);
      pos = end;
    } else {
      break;
    }
    if (cmd !== 'C' && cmd !== 'S') lastCubicControl = null;
    if (cmd !== 'Q' && cmd !== 'T') lastQuadControl = null;
  }
  return subpaths.filter((s) => s.points.length > 1);
}

function shapeSubpaths(name: string, attrs: Record<string, string>): Subpath[] | null {
  const num = (key: string, fallback = 0) => (attrs[key] ? Number(attrs[key]) : fallback);
  if (name === 'rect') {
    const x = num('x');
    const y = num('y');
    const w = num('width');
    const h = num('height');
    const rx = Math.min(num('rx', num('ry')), w / 2);
    const ry = Math.min(num('ry', num('rx')), h / 2);
    if (rx === 0 || ry === 0) {
      return [
        {
          points: [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h },
          ],
          closed: true,
        },
      ];
    }
    const points: GlyphPoint[] = [];
    const corners: [number, number, number][] = [
      [x + w - rx, y + ry, -Math.PI / 2],
      [x + w - rx, y + h - ry, 0],
      [x + rx, y + h - ry, Math.PI / 2],
      [x + rx, y + ry, Math.PI],
    ];
    for (const [cx, cy, from] of corners) {
      for (let i = 0; i <= 8; i++) {
        const t = from + (i / 8) * (Math.PI / 2);
        points.push({ x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) });
      }
    }
    return [{ points, closed: true }];
  }
  if (name === 'circle' || name === 'ellipse') {
    const cx = num('cx');
    const cy = num('cy');
    const rx = name === 'circle' ? num('r') : num('rx');
    const ry = name === 'circle' ? num('r') : num('ry');
    const points: GlyphPoint[] = [];
    for (let i = 0; i < 64; i++) {
      const t = (i / 64) * 2 * Math.PI;
      points.push({ x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) });
    }
    return [{ points, closed: true }];
  }
  if (name === 'line') {
    return [
      {
        points: [
          { x: num('x1'), y: num('y1') },
          { x: num('x2'), y: num('y2') },
        ],
        closed: false,
      },
    ];
  }
  if (name === 'polyline' || name === 'polygon') {
    const values = numbers(attrs.points ?? '');
    const points: GlyphPoint[] = [];
    for (let i = 0; i + 1 < values.length; i += 2) {
      points.push({ x: values[i] ?? 0, y: values[i + 1] ?? 0 });
    }
    return points.length > 1 ? [{ points, closed: name === 'polygon' }] : [];
  }
  return null;
}

/** Stroke a polyline into outline contour(s). Points already transformed. */
function strokeContours(
  subpath: Subpath,
  width: number,
  cap: string,
  join: string,
): GlyphPoint[][] {
  const half = width / 2;
  const pts = subpath.points.filter(
    (p, i) => i === 0 || p.x !== subpath.points[i - 1]?.x || p.y !== subpath.points[i - 1]?.y,
  );
  if (pts.length < 2 || half <= 0) return [];
  const normal = (a: GlyphPoint, b: GlyphPoint): GlyphPoint => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: -dy / len, y: dx / len };
  };
  const sidePoints = (side: 1 | -1): GlyphPoint[] => {
    const out: GlyphPoint[] = [];
    const count = subpath.closed ? pts.length : pts.length;
    for (let i = 0; i < count; i++) {
      const point = pts[i] as GlyphPoint;
      const prev = pts[(i - 1 + pts.length) % pts.length] as GlyphPoint;
      const nextPoint = pts[(i + 1) % pts.length] as GlyphPoint;
      const nPrev = normal(prev, point);
      const nNext = normal(point, nextPoint);
      const atStart = !subpath.closed && i === 0;
      const atEnd = !subpath.closed && i === pts.length - 1;
      if (atStart || atEnd) {
        const n = atStart ? nNext : nPrev;
        out.push({ x: point.x + side * half * n.x, y: point.y + side * half * n.y });
        continue;
      }
      // Miter direction: normalised sum of segment normals.
      let mx = nPrev.x + nNext.x;
      let my = nPrev.y + nNext.y;
      const mLen = Math.hypot(mx, my);
      if (mLen < 1e-6) {
        out.push({ x: point.x + side * half * nNext.x, y: point.y + side * half * nNext.y });
        continue;
      }
      mx /= mLen;
      my /= mLen;
      const cosHalf = mx * nNext.x + my * nNext.y;
      const miterLength = half / Math.max(cosHalf, 0.01);
      if (join === 'round') {
        const from = Math.atan2(side * nPrev.y, side * nPrev.x);
        const to = Math.atan2(side * nNext.y, side * nNext.x);
        let delta = to - from;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta < -Math.PI) delta += 2 * Math.PI;
        const steps = Math.max(2, Math.ceil(Math.abs(delta) / (Math.PI / 8)));
        for (let s = 0; s <= steps; s++) {
          const t = from + (delta * s) / steps;
          out.push({ x: point.x + half * Math.cos(t), y: point.y + half * Math.sin(t) });
        }
      } else if (join === 'bevel' || miterLength > half * 4) {
        out.push({ x: point.x + side * half * nPrev.x, y: point.y + side * half * nPrev.y });
        out.push({ x: point.x + side * half * nNext.x, y: point.y + side * half * nNext.y });
      } else {
        out.push({ x: point.x + side * miterLength * mx, y: point.y + side * miterLength * my });
      }
    }
    return out;
  };
  const left = sidePoints(1);
  const right = sidePoints(-1);
  if (subpath.closed) return [left, right.reverse()];
  const capPoints = (point: GlyphPoint, toward: GlyphPoint): GlyphPoint[] => {
    const dir = { x: point.x - toward.x, y: point.y - toward.y };
    const len = Math.hypot(dir.x, dir.y) || 1;
    dir.x /= len;
    dir.y /= len;
    const n = { x: -dir.y, y: dir.x };
    if (cap === 'square') {
      return [
        { x: point.x + half * dir.x + half * n.x, y: point.y + half * dir.y + half * n.y },
        { x: point.x + half * dir.x - half * n.x, y: point.y + half * dir.y - half * n.y },
      ];
    }
    if (cap === 'round') {
      const out: GlyphPoint[] = [];
      const from = Math.atan2(n.y, n.x);
      for (let s = 1; s < 8; s++) {
        const t = from - (s / 8) * Math.PI;
        out.push({ x: point.x + half * Math.cos(t), y: point.y + half * Math.sin(t) });
      }
      return out;
    }
    return [];
  };
  const first = pts[0] as GlyphPoint;
  const second = pts[1] as GlyphPoint;
  const last = pts[pts.length - 1] as GlyphPoint;
  const beforeLast = pts[pts.length - 2] as GlyphPoint;
  return [
    [
      ...left,
      ...capPoints(last, beforeLast),
      ...right.reverse(),
      ...capPoints(first, second).reverse(),
    ],
  ];
}

function signedArea(points: GlyphPoint[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as GlyphPoint;
    const b = points[(i + 1) % points.length] as GlyphPoint;
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function pointInPolygon(point: GlyphPoint, polygon: GlyphPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as GlyphPoint;
    const b = polygon[j] as GlyphPoint;
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

const UNSUPPORTED = new Set([
  'text',
  'image',
  'use',
  'foreignobject',
  'clippath',
  'mask',
  'pattern',
]);

export function svgGlyphContours(svg: string): SvgGlyphResult {
  const rootMatch = svg.match(/<svg\b([^>]*)>/i);
  if (!rootMatch) return { error: 'not an SVG document' };
  const rootAttrs = attrsOf(rootMatch[1] ?? '');
  const viewBox = numbers(rootAttrs.viewBox ?? '');
  const width = viewBox.length === 4 ? (viewBox[2] ?? 0) : Number(rootAttrs.width) || 24;
  const height = viewBox.length === 4 ? (viewBox[3] ?? 0) : Number(rootAttrs.height) || 24;
  const minX = viewBox.length === 4 ? (viewBox[0] ?? 0) : 0;
  const minY = viewBox.length === 4 ? (viewBox[1] ?? 0) : 0;
  if (!(width > 0) || !(height > 0)) return { error: 'SVG has no usable viewBox' };
  const scale = 1000 / height;
  const toFont = (p: GlyphPoint): GlyphPoint => ({
    x: (p.x - minX) * scale,
    y: (minY + height - p.y) * scale,
  });

  const contours: GlyphPoint[][] = [];
  const stack: { name: string; matrix: Matrix; paint: Paint }[] = [
    { name: 'svg', matrix: IDENTITY, paint: paintOf(rootAttrs, DEFAULT_PAINT) },
  ];
  let inDefs = 0;
  for (const match of svg.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>/g)) {
    const closing = match[1] === '/';
    const name = (match[2] ?? '').toLowerCase();
    const selfClosing = match[4] === '/' || name === 'path' || shapeSubpaths(name, {}) !== null;
    if (name === 'svg') continue;
    if (closing) {
      if (name === 'defs') inDefs = Math.max(0, inDefs - 1);
      if (stack.some((entry) => entry.name === name)) {
        while (stack.length > 1 && stack[stack.length - 1]?.name !== name) stack.pop();
        if (stack.length > 1) stack.pop();
      }
      continue;
    }
    const attrs = attrsOf(match[3] ?? '');
    const parent = stack[stack.length - 1] as { matrix: Matrix; paint: Paint };
    const matrix = multiply(parent.matrix, parseTransform(attrs.transform));
    const paint = paintOf(attrs, parent.paint);
    if (name === 'defs') {
      inDefs++;
      if (!selfClosing) stack.push({ name, matrix, paint });
      continue;
    }
    if (inDefs > 0) continue;
    if (UNSUPPORTED.has(name)) return { error: `SVG <${name}> cannot become a glyph` };
    if (attrs['stroke-dasharray'] && attrs['stroke-dasharray'] !== 'none') {
      return { error: 'dashed strokes cannot become a glyph' };
    }
    if (attrs['clip-path'] || attrs.mask)
      return { error: 'clipped/masked SVG cannot become a glyph' };
    const subpaths = name === 'path' ? parsePath(attrs.d ?? '') : shapeSubpaths(name, attrs);
    if (subpaths) {
      for (const paintValue of [paint.fill, paint.stroke]) {
        if (paintValue.startsWith('url('))
          return { error: 'gradient/pattern paint cannot become a glyph' };
      }
      const detScale = Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2])) || 1;
      for (const subpath of subpaths) {
        const transformed: Subpath = {
          points: subpath.points.map((p) => apply(matrix, p)),
          closed: subpath.closed,
        };
        if (paint.fill !== 'none') {
          contours.push(transformed.points.map(toFont));
        }
        if (paint.stroke !== 'none') {
          for (const outline of strokeContours(
            transformed,
            paint.strokeWidth * detScale,
            paint.lineCap,
            paint.lineJoin,
          )) {
            contours.push(outline.map(toFont));
          }
        }
      }
    } else if (!selfClosing) {
      stack.push({ name, matrix, paint });
    }
  }
  const cleaned = contours
    .map((contour) =>
      contour.filter((p, i) => {
        const prev = contour[i - 1];
        return !prev || Math.abs(p.x - prev.x) > 0.01 || Math.abs(p.y - prev.y) > 0.01;
      }),
    )
    .filter((contour) => contour.length > 2 && Math.abs(signedArea(contour)) > 1);
  if (cleaned.length === 0) return { error: 'SVG has no filled or stroked shapes' };
  // Nonzero winding: outer contours clockwise (negative area in
  // y-up font space), holes counter-clockwise by nesting depth.
  const oriented = cleaned.map((contour, index) => {
    const probe = contour[0] as GlyphPoint;
    const depth = cleaned.filter(
      (other, otherIndex) => otherIndex !== index && pointInPolygon(probe, other),
    ).length;
    const wantNegative = depth % 2 === 0;
    const isNegative = signedArea(contour) < 0;
    return wantNegative === isNegative ? contour : [...contour].reverse();
  });
  return { contours: oriented, advanceWidth: Math.round(width * scale) };
}
