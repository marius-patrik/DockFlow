import {
  defaultAppearance,
  fillItem,
  newId,
  type Subpath,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorNode,
} from './model';

/**
 * Image Trace engine (parity §15): deterministic colour quantisation
 * (median-cut with a fixed seed order), connected-component labelling,
 * marching-squares boundary tracing and Ramer–Douglas–Peucker
 * simplification. Pure: the server decodes pixels with sharp, the panel
 * can run the same engine on canvas pixels. Same input + options always
 * produce the same paths (deterministic seed for repeatability).
 */

export type TraceMode = 'color' | 'grayscale' | 'black-white';
export type TraceMethod = 'abutting' | 'overlapping';

export interface TraceOptions {
  mode: TraceMode;
  /** Palette size cap (colour/grayscale modes). */
  colors: number;
  /** 0 tight … 100 loose path fitting. */
  paths: number;
  /** 0 sharp … 100 smooth corners. */
  corners: number;
  /** Ignore regions smaller than this many pixels. */
  noise: number;
  method: TraceMethod;
  ignoreWhite: boolean;
  snapCurvesToLines: boolean;
  createFills: boolean;
  createStrokes: boolean;
  palette: 'automatic' | 'limited' | 'full-tone' | 'document';
  /** Document-library palette (hex) when palette = 'document'. */
  documentColors?: string[];
  threshold: number; // black-white mode, 0..255
}

export const defaultTraceOptions = (): TraceOptions => ({
  mode: 'color',
  colors: 16,
  paths: 50,
  corners: 50,
  noise: 10,
  method: 'abutting',
  ignoreWhite: false,
  snapCurvesToLines: false,
  createFills: true,
  createStrokes: false,
  palette: 'automatic',
  threshold: 128,
});

export const TRACE_PRESETS: Record<string, Partial<TraceOptions>> = {
  'high-fidelity-photo': { mode: 'color', colors: 64, paths: 25, corners: 60, noise: 4 },
  'low-fidelity-photo': { mode: 'color', colors: 16, paths: 55, corners: 50, noise: 12 },
  '3-colors': { mode: 'color', colors: 3, paths: 50, noise: 10 },
  '6-colors': { mode: 'color', colors: 6, paths: 50, noise: 10 },
  '16-colors': { mode: 'color', colors: 16, paths: 45, noise: 8 },
  grayscale: { mode: 'grayscale', colors: 12, paths: 50, noise: 10 },
  'black-and-white': { mode: 'black-white', colors: 2, paths: 40, noise: 6, threshold: 128 },
  outline: {
    mode: 'black-white',
    colors: 2,
    paths: 30,
    noise: 4,
    createStrokes: true,
    createFills: false,
  },
  'sketched-art': { mode: 'grayscale', colors: 6, paths: 70, corners: 80, noise: 20 },
  silhouette: { mode: 'black-white', colors: 2, paths: 60, noise: 40, ignoreWhite: true },
  'line-art': {
    mode: 'black-white',
    colors: 2,
    paths: 25,
    corners: 20,
    noise: 3,
    snapCurvesToLines: true,
  },
  'technical-drawing': {
    mode: 'black-white',
    colors: 2,
    paths: 15,
    corners: 0,
    noise: 2,
    snapCurvesToLines: true,
  },
};

export interface TraceResult {
  nodes: VectorNode[];
  palette: string[];
  regionCount: number;
  anchorCount: number;
}

type Rgb = [number, number, number];
const hex = ([r, g, b]: Rgb) =>
  `#${[r, g, b]
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const parseHex = (value: string): Rgb => {
  const m = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return [0, 0, 0];
  const n = Number.parseInt(m[1] ?? '0', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Deterministic median-cut quantisation over opaque pixels. */
export function quantizePalette(pixels: Rgb[], count: number): Rgb[] {
  if (pixels.length === 0) return [];
  let boxes: Rgb[][] = [pixels];
  while (boxes.length < count) {
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255;
        let hi = 0;
        for (const p of box) {
          const value = p[c] ?? 0;
          if (value < lo) lo = value;
          if (value > hi) hi = value;
        }
        if (hi - lo > bestRange) {
          bestRange = hi - lo;
          best = i;
          bestChannel = c;
        }
      }
    });
    const bestBox = boxes[best];
    if (best < 0 || bestRange === 0 || !bestBox) break;
    const box = [...bestBox].sort((a, b) => (a[bestChannel] ?? 0) - (b[bestChannel] ?? 0));
    const mid = Math.floor(box.length / 2);
    boxes = [...boxes.slice(0, best), box.slice(0, mid), box.slice(mid), ...boxes.slice(best + 1)];
  }
  return boxes
    .filter((box) => box.length > 0)
    .map((box) => {
      const sum: Rgb = [0, 0, 0];
      for (const p of box) {
        sum[0] += p[0];
        sum[1] += p[1];
        sum[2] += p[2];
      }
      return [sum[0] / box.length, sum[1] / box.length, sum[2] / box.length] as Rgb;
    });
}

function nearestIndex(palette: Rgb[], p: Rgb): number {
  let best = 0;
  let bestDist = Infinity;
  palette.forEach((c, i) => {
    const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  });
  return best;
}

/** Ramer–Douglas–Peucker simplification of a closed ring. */
export function simplifyRing(points: Vec[], epsilon: number): Vec[] {
  if (points.length < 4 || epsilon <= 0) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop() as [number, number];
    const pa = points[a];
    const pb = points[b];
    if (pa === undefined || pb === undefined) break;
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const len = Math.hypot(dx, dy) || 1;
    let worst = -1;
    let worstDist = epsilon;
    for (let i = a + 1; i < b; i++) {
      const point = points[i];
      if (!point) continue;
      const d = Math.abs((point.x - pa.x) * dy - (point.y - pa.y) * dx) / len;
      if (d > worstDist) {
        worstDist = d;
        worst = i;
      }
    }
    if (worst > 0) {
      keep[worst] = true;
      stack.push([a, worst], [worst, b]);
    }
  }
  const out = points.filter((_, i) => keep[i]);
  return out.length >= 3 ? out : points;
}

/**
 * Boundary rings of a binary mask via edge following on the pixel grid:
 * every exposed cell edge becomes a directed segment, segments chain into
 * rings. Exact for orthogonal shapes; simplification smooths the rest.
 */
export function maskBoundaryRings(mask: Uint8Array, width: number, height: number): Vec[][] {
  const edges = new Map<string, Vec[]>();
  const add = (from: Vec, to: Vec) => {
    const key = `${from.x},${from.y}`;
    const list = edges.get(key) ?? [];
    list.push(to);
    edges.set(key, list);
  };
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add({ x, y }, { x: x + 1, y });
      if (!at(x + 1, y)) add({ x: x + 1, y }, { x: x + 1, y: y + 1 });
      if (!at(x, y + 1)) add({ x: x + 1, y: y + 1 }, { x, y: y + 1 });
      if (!at(x - 1, y)) add({ x, y: y + 1 }, { x, y });
    }
  }
  const rings: Vec[][] = [];
  while (edges.size > 0) {
    const [startKey, first] = edges.entries().next().value as [string, Vec[]];
    const [sx = 0, sy = 0] = startKey.split(',').map(Number);
    const ring: Vec[] = [{ x: sx, y: sy }];
    const firstCurrent = first.pop();
    if (first.length === 0) edges.delete(startKey);
    if (!firstCurrent) continue;
    let current: Vec = firstCurrent;
    let guard = width * height * 4 + 16;
    while (!(current.x === sx && current.y === sy) && guard-- > 0) {
      ring.push(current);
      const key = `${current.x},${current.y}`;
      const nexts = edges.get(key);
      if (!nexts || nexts.length === 0) break;
      // Prefer turning right (keeps holes as separate rings).
      const prev = ring[ring.length - 2] ?? ring[0];
      if (prev === undefined) break;
      const dir = { x: Math.sign(current.x - prev.x), y: Math.sign(current.y - prev.y) };
      let pick = 0;
      let pickScore = -Infinity;
      nexts.forEach((n, i) => {
        const d = { x: Math.sign(n.x - current.x), y: Math.sign(n.y - current.y) };
        const cross = dir.x * d.y - dir.y * d.x;
        const dot = dir.x * d.x + dir.y * d.y;
        const score = cross * 2 + dot;
        if (score > pickScore) {
          pickScore = score;
          pick = i;
        }
      });
      const nextCurrent = nexts.splice(pick, 1)[0];
      if (nexts.length === 0) edges.delete(key);
      if (!nextCurrent) break;
      current = nextCurrent;
    }
    if (ring.length >= 4) rings.push(ring);
  }
  return rings;
}

function ringToSubpath(ring: Vec[], options: TraceOptions, scale: Vec, origin: Vec): Subpath {
  const epsilon = 0.2 + (options.paths / 100) * 2.4;
  let pts = simplifyRing(ring, epsilon);
  // Drop collinear points (snap curves to lines makes this aggressive).
  const collinearEps = options.snapCurvesToLines ? 0.35 : 0.02;
  pts = pts.filter((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length] ?? p;
    const b = pts[(i + 1) % pts.length] ?? p;
    const area = Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x));
    return area > collinearEps;
  });
  if (pts.length < 3) pts = ring.slice(0, Math.max(3, ring.length));
  const mapped = pts.map((p) => ({ x: origin.x + p.x * scale.x, y: origin.y + p.y * scale.y }));
  const smooth = options.corners / 100;
  return {
    closed: true,
    anchors: mapped.map((point, i) => {
      if (smooth < 0.15) return { point };
      const prev = mapped[(i + mapped.length - 1) % mapped.length] ?? point;
      const next = mapped[(i + 1) % mapped.length] ?? point;
      const k = smooth * 0.18;
      return {
        point,
        inHandle: { x: point.x + (prev.x - next.x) * k, y: point.y + (prev.y - next.y) * k },
        outHandle: { x: point.x + (next.x - prev.x) * k, y: point.y + (next.y - prev.y) * k },
        smooth: true,
      };
    }),
  };
}

/**
 * Trace RGBA pixels into path nodes fitted into `rect` (points).
 * Abutting: one node per colour with all its regions as subpaths.
 * Overlapping: one node per connected region, largest first (paint order).
 */
export function tracePixels(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  rect: { x: number; y: number; width: number; height: number },
  options: TraceOptions,
): TraceResult {
  const count = width * height;
  const samples: Rgb[] = [];
  const stride = Math.max(1, Math.floor(count / 60000));
  for (let i = 0; i < count; i += stride) {
    const o = i * 4;
    if ((rgba[o + 3] ?? 0) < 16) continue;
    let rgb: Rgb = [rgba[o] ?? 0, rgba[o + 1] ?? 0, rgba[o + 2] ?? 0];
    if (options.mode !== 'color') {
      const g = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      rgb = [g, g, g];
    }
    samples.push(rgb);
  }
  let palette: Rgb[];
  if (options.mode === 'black-white')
    palette = [
      [0, 0, 0],
      [255, 255, 255],
    ];
  else if (options.palette === 'document' && options.documentColors?.length)
    palette = options.documentColors.map(parseHex);
  else if (options.palette === 'full-tone')
    palette = quantizePalette(samples, Math.min(256, Math.max(options.colors, 64)));
  else if (options.palette === 'limited')
    palette = quantizePalette(samples, Math.min(options.colors, 8));
  else palette = quantizePalette(samples, Math.max(2, Math.min(256, options.colors)));
  if (palette.length === 0) palette = [[0, 0, 0]];

  const labels = new Int32Array(count).fill(-1);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    if ((rgba[o + 3] ?? 0) < 16) continue;
    let rgb: Rgb = [rgba[o] ?? 0, rgba[o + 1] ?? 0, rgba[o + 2] ?? 0];
    if (options.mode === 'black-white') {
      const g = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      labels[i] = g < options.threshold ? 0 : 1;
      continue;
    }
    if (options.mode === 'grayscale') {
      const g = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      rgb = [g, g, g];
    }
    labels[i] = nearestIndex(palette, rgb);
  }

  const scale = { x: rect.width / width, y: rect.height / height };
  const origin = { x: rect.x, y: rect.y };
  const nodes: VectorNode[] = [];
  let regionCount = 0;
  let anchorCount = 0;
  const isWhite = (c: Rgb) => c[0] > 242 && c[1] > 242 && c[2] > 242;
  const makeNode = (color: Rgb, subpaths: Subpath[], name: string): VectorNode => {
    const appearance = defaultAppearance();
    appearance.items = [];
    if (options.createStrokes) appearance.items.push(strokeItem(solidPaint(hex(color)), 1));
    if (options.createFills || !options.createStrokes)
      appearance.items.push(fillItem(solidPaint(hex(color))));
    return {
      kind: 'path',
      id: newId('trace'),
      name,
      subpaths,
      fillRule: 'evenodd',
      appearance,
      visible: true,
      locked: false,
    };
  };

  if (options.method === 'abutting') {
    palette.forEach((color, index) => {
      if (options.ignoreWhite && isWhite(color)) return;
      const mask = new Uint8Array(count);
      let area = 0;
      for (let i = 0; i < count; i++)
        if (labels[i] === index) {
          mask[i] = 1;
          area++;
        }
      if (area <= options.noise) return;
      const rings = maskBoundaryRings(mask, width, height).filter((ring) => ring.length >= 4);
      if (rings.length === 0) return;
      regionCount += rings.length;
      const subpaths = rings.map((ring) => ringToSubpath(ring, options, scale, origin));
      anchorCount += subpaths.reduce((n, sp) => n + sp.anchors.length, 0);
      nodes.push(makeNode(color, subpaths, `Trace ${hex(color)}`));
    });
  } else {
    const seen = new Uint8Array(count);
    const regions: { color: Rgb; mask: Uint8Array; area: number }[] = [];
    for (let i = 0; i < count; i++) {
      if ((labels[i] ?? -1) < 0 || seen[i]) continue;
      const label = labels[i];
      if (label === undefined) continue;
      const mask = new Uint8Array(count);
      const stack = [i];
      seen[i] = 1;
      let area = 0;
      while (stack.length > 0) {
        const at = stack.pop() as number;
        mask[at] = 1;
        area++;
        const x = at % width;
        const y = Math.floor(at / width);
        for (const [nx, ny] of [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ] as const) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const n = ny * width + nx;
          if (!seen[n] && labels[n] === label) {
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
      const color: Rgb = palette[label] ?? [0, 0, 0];
      if (area > options.noise && !(options.ignoreWhite && isWhite(color)))
        regions.push({ color, mask, area });
    }
    regions.sort((a, b) => b.area - a.area);
    for (const region of regions.slice(0, 4000)) {
      const rings = maskBoundaryRings(region.mask, width, height);
      if (rings.length === 0) continue;
      regionCount += 1;
      const subpaths = rings.map((ring) => ringToSubpath(ring, options, scale, origin));
      anchorCount += subpaths.reduce((n, sp) => n + sp.anchors.length, 0);
      nodes.push(makeNode(region.color, subpaths, `Trace region ${hex(region.color)}`));
    }
  }
  return { nodes, palette: palette.map(hex), regionCount, anchorCount };
}

/** Effective resolution (ppi) of a placed image at its current size. */
export function effectivePpi(naturalWidth: number, placedWidthPt: number): number {
  if (placedWidthPt <= 0) return 0;
  return Math.round((naturalWidth / (placedWidthPt / 72)) * 10) / 10;
}
