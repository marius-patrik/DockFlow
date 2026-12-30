import { maskBoundaryRings } from './mask-boundary-rings';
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
import { quantizePalette } from './quantize-palette';
import { simplifyRing } from './simplify-ring';
import type { Rgb, TraceOptions, TraceResult } from './trace';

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
