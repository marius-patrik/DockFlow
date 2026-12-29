/**
 * Image slice 33 (§48): pure live-shape geometry — outlines,
 * boolean coverage, dash segmentation, frame fit, SVG/CSS copy.
 */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface Point {
  x: number;
  y: number;
}
export type VerifyShapeKind = 'rect' | 'rounded-rect' | 'ellipse' | 'polygon' | 'star' | 'line';

export interface ShapeSpec {
  shape: VerifyShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Uniform radius or per-corner [tl,tr,br,bl]. */
  radius?: number | [number, number, number, number];
  sides?: number;
  points?: number;
  innerRadius?: number;
  smoothIndent?: number;
  arrowStart?: boolean;
  arrowEnd?: boolean;
  arrowWidth?: number;
  arrowLength?: number;
  arrowConcavity?: number;
}

function cornerArc(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): Point[] {
  if (r <= 0) return [{ x: cx, y: cy }];
  const steps = 8;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

/** Closed outline polygon for a live shape (line returns its shaft+heads). */
export function shapeOutline(spec: ShapeSpec): Point[] {
  const { x, y, width: w, height: h } = spec;
  const cx = x + w / 2;
  const cy = y + h / 2;
  switch (spec.shape) {
    case 'rect':
      return [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'rounded-rect': {
      const maxR = Math.min(w, h) / 2;
      const radii = (
        Array.isArray(spec.radius)
          ? spec.radius
          : [spec.radius ?? 12, spec.radius ?? 12, spec.radius ?? 12, spec.radius ?? 12]
      ).map((r) => clamp(r, 0, maxR)) as [number, number, number, number];
      const [tl, tr, br, bl] = radii;
      return [
        ...cornerArc(x + tl, y + tl, tl, 180, 270),
        ...cornerArc(x + w - tr, y + tr, tr, 270, 360),
        ...cornerArc(x + w - br, y + h - br, br, 0, 90),
        ...cornerArc(x + bl, y + h - bl, bl, 90, 180),
      ];
    }
    case 'ellipse': {
      const steps = 64;
      return Array.from({ length: steps }, (_, i) => {
        const a = (i / steps) * Math.PI * 2;
        return { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) };
      });
    }
    case 'polygon': {
      const sides = clamp(Math.round(spec.sides ?? 6), 3, 64);
      const indent = clamp(spec.smoothIndent ?? 0, 0, 0.9);
      const pts: Point[] = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        pts.push({ x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) });
        if (indent > 0) {
          const mid = a + Math.PI / sides;
          const r = 1 - indent;
          pts.push({ x: cx + (w / 2) * r * Math.cos(mid), y: cy + (h / 2) * r * Math.sin(mid) });
        }
      }
      return pts;
    }
    case 'star': {
      const points = clamp(Math.round(spec.points ?? 5), 3, 64);
      const inner = clamp(spec.innerRadius ?? 0.5, 0.05, 0.95);
      return Array.from({ length: points * 2 }, (_, i) => {
        const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 1 : inner;
        return { x: cx + (w / 2) * r * Math.cos(a), y: cy + (h / 2) * r * Math.sin(a) };
      });
    }
    case 'line': {
      const from = { x, y };
      const to = { x: x + w, y: y + h };
      const pts: Point[] = [from, to];
      const head = (tip: Point, toward: Point) => {
        const angle = Math.atan2(toward.y - tip.y, toward.x - tip.x);
        const length = spec.arrowLength ?? 16;
        const halfWidth = (spec.arrowWidth ?? 12) / 2;
        const concavity = clamp(spec.arrowConcavity ?? 0, -1, 1) * length * 0.5;
        const baseX = tip.x + Math.cos(angle) * length;
        const baseY = tip.y + Math.sin(angle) * length;
        const px = -Math.sin(angle);
        const py = Math.cos(angle);
        return [
          tip,
          { x: baseX + px * halfWidth, y: baseY + py * halfWidth },
          {
            x: tip.x + Math.cos(angle) * (length - concavity),
            y: tip.y + Math.sin(angle) * (length - concavity),
          },
          { x: baseX - px * halfWidth, y: baseY - py * halfWidth },
        ];
      };
      if (spec.arrowEnd) pts.push(...head(to, from));
      if (spec.arrowStart) pts.push(...head(from, to));
      return pts;
    }
  }
}

export function polygonArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum / 2);
}

export function polygonBounds(points: Point[]) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}

export type PathOperation = 'combine' | 'subtract' | 'intersect' | 'exclude';
/** Exact boolean coverage on a unit grid over the union bounds. */
export function booleanCoverage(a: Point[], b: Point[], op: PathOperation): number {
  const bounds = polygonBounds([...a, ...b]);
  let count = 0;
  for (let gy = Math.floor(bounds.minY); gy < Math.ceil(bounds.maxY); gy++)
    for (let gx = Math.floor(bounds.minX); gx < Math.ceil(bounds.maxX); gx++) {
      const centre = { x: gx + 0.5, y: gy + 0.5 };
      const inA = pointInPolygon(centre, a);
      const inB = pointInPolygon(centre, b);
      const keep =
        op === 'combine'
          ? inA || inB
          : op === 'subtract'
            ? inA && !inB
            : op === 'intersect'
              ? inA && inB
              : inA !== inB;
      if (keep) count++;
    }
  return count;
}

export interface LiveShapeResize {
  width: number;
  height: number;
  radii: [number, number, number, number];
}

/** Resize a live rounded rect; linked radii scale with the smaller side. */
export function resizeLiveShape(
  spec: ShapeSpec,
  next: { width: number; height: number },
  options: { linkRadii?: boolean; snapToPixel?: boolean } = {},
): LiveShapeResize {
  const snap = (v: number) => (options.snapToPixel ? Math.round(v) : v);
  const width = Math.max(1, snap(next.width));
  const height = Math.max(1, snap(next.height));
  const maxR = Math.min(width, height) / 2;
  const base = Array.isArray(spec.radius)
    ? spec.radius
    : [spec.radius ?? 12, spec.radius ?? 12, spec.radius ?? 12, spec.radius ?? 12];
  const scale = options.linkRadii
    ? Math.min(width / Math.max(1, spec.width), height / Math.max(1, spec.height))
    : 1;
  const radii = base.map((r) => clamp(snap(r * scale), 0, maxR)) as [
    number,
    number,
    number,
    number,
  ];
  return { width, height, radii };
}

export function snapPoint(point: Point, options: { alignEdges?: boolean } = {}): Point {
  if (!options.alignEdges) return point;
  return { x: Math.round(point.x) + 0.5, y: Math.round(point.y) + 0.5 };
}

/** Visible dash segments [start,end] along a path of given length. */
export function dashSegments(
  pathLength: number,
  dash: number[],
  offset = 0,
): { start: number; end: number }[] {
  if (!dash.length || dash.every((d) => d <= 0)) return [{ start: 0, end: pathLength }];
  const pattern = dash.length % 2 === 1 ? [...dash, ...dash] : dash;
  const period = pattern.reduce((s, d) => s + d, 0);
  let cursor = -(((offset % period) + period) % period);
  const segments: { start: number; end: number }[] = [];
  let index = 0;
  while (cursor < pathLength) {
    const len = pattern[index % pattern.length]!;
    if (index % 2 === 0) {
      const start = Math.max(0, cursor);
      const end = Math.min(pathLength, cursor + len);
      if (end > start) segments.push({ start, end });
    }
    cursor += len;
    index++;
  }
  return segments;
}

/** Stroke centre offset from the path for align inside/centre/outside. */
export function strokeAlignOffset(align: 'inside' | 'center' | 'outside', width: number): number {
  return align === 'inside' ? -width / 2 : align === 'outside' ? width / 2 : 0;
}

export interface FrameFit {
  rect: { x: number; y: number; width: number; height: number };
  crop: { x: number; y: number; width: number; height: number };
  scale: number;
}

/** Placed-image rect + source crop inside a frame. */
export function frameFit(
  source: { width: number; height: number },
  frame: { x: number; y: number; width: number; height: number },
  fit: 'cover' | 'contain' | 'fill',
  options: { scale?: number; offsetX?: number; offsetY?: number } = {},
): FrameFit {
  const userScale = options.scale ?? 1;
  if (fit === 'fill') {
    return {
      rect: { ...frame },
      crop: { x: 0, y: 0, width: source.width, height: source.height },
      scale: userScale,
    };
  }
  const base =
    fit === 'cover'
      ? Math.max(frame.width / source.width, frame.height / source.height)
      : Math.min(frame.width / source.width, frame.height / source.height);
  const scale = base * userScale;
  const width = source.width * scale;
  const height = source.height * scale;
  const x = frame.x + (frame.width - width) / 2 + (options.offsetX ?? 0);
  const y = frame.y + (frame.height - height) / 2 + (options.offsetY ?? 0);
  const cropX = clamp((frame.x - x) / scale, 0, source.width);
  const cropY = clamp((frame.y - y) / scale, 0, source.height);
  return {
    rect: { x, y, width, height },
    crop: {
      x: cropX,
      y: cropY,
      width: clamp(frame.width / scale, 0, source.width - cropX),
      height: clamp(frame.height / scale, 0, source.height - cropY),
    },
    scale,
  };
}

const fmt = (n: number) => Math.round(n * 100) / 100;

/** Copy shape as standalone SVG. */
export function shapeSvg(
  spec: ShapeSpec,
  style: { fill: string; stroke?: string; strokeWidth?: number },
): string {
  const pts = shapeOutline(spec);
  const d = `M ${pts.map((p) => `${fmt(p.x)} ${fmt(p.y)}`).join(' L ')} Z`;
  const stroke = style.stroke
    ? ` stroke="${style.stroke}" stroke-width="${style.strokeWidth ?? 1}"`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(spec.x)} ${fmt(spec.y)} ${fmt(spec.width)} ${fmt(spec.height)}"><path d="${d}" fill="${style.fill}"${stroke}/></svg>`;
}

/** Copy CSS for rect/rounded/ellipse shapes (others report clip-path). */
export function shapeCss(
  spec: ShapeSpec,
  style: { fill: string; stroke?: string; strokeWidth?: number },
): string {
  const lines = [
    `width: ${fmt(spec.width)}px;`,
    `height: ${fmt(spec.height)}px;`,
    `background: ${style.fill};`,
  ];
  if (style.stroke) lines.push(`border: ${style.strokeWidth ?? 1}px solid ${style.stroke};`);
  if (spec.shape === 'ellipse') lines.push('border-radius: 50%;');
  else if (spec.shape === 'rounded-rect') {
    const radii = Array.isArray(spec.radius)
      ? spec.radius
      : [spec.radius ?? 12, spec.radius ?? 12, spec.radius ?? 12, spec.radius ?? 12];
    lines.push(`border-radius: ${radii.map((r) => `${fmt(r)}px`).join(' ')};`);
  } else if (spec.shape !== 'rect') {
    const pts = shapeOutline(spec).map(
      (p) =>
        `${fmt(((p.x - spec.x) / spec.width) * 100)}% ${fmt(((p.y - spec.y) / spec.height) * 100)}%`,
    );
    lines.push(`clip-path: polygon(${pts.join(', ')});`);
  }
  return lines.join('\n');
}
