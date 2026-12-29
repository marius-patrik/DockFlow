/** Part 1 of 2 — split from ../cam-surface.ts; entry re-exports all parts. */
import type {
  CadCamBounds,
  CadCamGeometry,
  CadCamMove,
  CadCamOperation,
  CadCamSetup,
  CadCamSurface,
  CadCamTool,
} from '../../cad-types';

export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
export type Pt = [number, number];

export interface AdvancedCamContext {
  setup: CadCamSetup;
  stock: CadCamBounds;
  machineAxes: number;
  tool: CadCamTool;
  topZ: number;
  depth: number;
  stepover: number;
  stepdown: number;
  feed: number;
  plungeFeed: number;
  safeZ: number;
  leave: number;
}

export interface AdvancedCamOutput {
  moves: CadCamMove[];
  warnings: string[];
  metrics: Record<string, number>;
  orientation?: { aDeg: number; bDeg: number } | undefined;
  turning?:
    | {
        cycle: 'thread' | 'groove' | 'part' | 'transfer' | 'live-tool';
        pitchMm?: number | undefined;
        starts?: number | undefined;
        infeed?: NonNullable<CadCamOperation['infeed']> | undefined;
        events?: string[] | undefined;
      }
    | undefined;
  probe?:
    | {
        kind: NonNullable<CadCamOperation['probeKind']>;
        points: Array<[number, number, number]>;
        macros: string[];
      }
    | undefined;
}

export const SURFACE_OPERATION_KINDS = new Set([
  'adaptive-3d',
  'horizontal-clearing',
  'parallel-finishing',
  'contour-finishing',
  'scallop-finishing',
  'pencil-finishing',
  'radial-finishing',
  'spiral-finishing',
  'morphed-spiral',
  'flow-finishing',
  'steep-shallow',
  'flat-finishing',
  'indexed-3plus2',
  'swarf',
  'multi-axis-contour',
]);

export function geometryBounds(
  geometry: CadCamGeometry,
  stock: CadCamBounds,
): { minX: number; minY: number; maxX: number; maxY: number } {
  if (geometry.kind === 'rect')
    return {
      minX: geometry.x,
      minY: geometry.y,
      maxX: geometry.x + geometry.width,
      maxY: geometry.y + geometry.height,
    };
  if (geometry.kind === 'circle')
    return {
      minX: geometry.cx - geometry.radius,
      minY: geometry.cy - geometry.radius,
      maxX: geometry.cx + geometry.radius,
      maxY: geometry.cy + geometry.radius,
    };
  const points = geometry.points;
  if (points.length === 0)
    return { minX: stock.min[0], minY: stock.min[1], maxX: stock.max[0], maxY: stock.max[1] };
  return {
    minX: Math.min(...points.map((p) => p[0])),
    minY: Math.min(...points.map((p) => p[1])),
    maxX: Math.max(...points.map((p) => p[0])),
    maxY: Math.max(...points.map((p) => p[1])),
  };
}

export function boundaryPolygon(geometry: CadCamGeometry, stock: CadCamBounds): Pt[] {
  if (geometry.kind === 'polygon') return geometry.points;
  const b = geometryBounds(geometry, stock);
  if (geometry.kind === 'circle') {
    const points: Pt[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      points.push([
        geometry.cx + Math.cos(a) * geometry.radius,
        geometry.cy + Math.sin(a) * geometry.radius,
      ]);
    }
    return points;
  }
  return [
    [b.minX, b.minY],
    [b.maxX, b.minY],
    [b.maxX, b.maxY],
    [b.minX, b.maxY],
  ];
}

export function pointInPolygon(x: number, y: number, polygon: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Heightfield/analytic target surface over the operation boundary. */
export class CamSurfaceModel {
  readonly bounds: { minX: number; minY: number; maxX: number; maxY: number };
  readonly baseZ: number;
  private readonly spec: CadCamSurface;
  private readonly amplitude: number;

  constructor(
    private readonly op: CadCamOperation,
    ctx: AdvancedCamContext,
  ) {
    this.bounds = geometryBounds(op.geometry, ctx.stock);
    this.spec = op.surface ?? { kind: 'dome' };
    this.baseZ = this.spec.baseZMm ?? ctx.topZ - ctx.depth;
    this.amplitude = clamp(this.spec.amplitudeMm ?? ctx.depth, 0, 1000);
  }

  height(x: number, y: number): number {
    const { minX, minY, maxX, maxY } = this.bounds;
    const u = clamp((x - minX) / Math.max(maxX - minX, 1e-6), 0, 1);
    const v = clamp((y - minY) / Math.max(maxY - minY, 1e-6), 0, 1);
    const a = this.amplitude;
    switch (this.spec.kind) {
      case 'plane':
        return this.baseZ + a * u;
      case 'dish':
        return this.baseZ + a * (1 - Math.sin(Math.PI * u) * Math.sin(Math.PI * v));
      case 'wave': {
        const wavelength = Math.max(this.spec.wavelengthMm ?? (maxX - minX) / 3, 1);
        return this.baseZ + a * 0.5 * (1 + Math.sin(((x - minX) / wavelength) * Math.PI * 2));
      }
      case 'saddle':
        return this.baseZ + a * (0.5 + (u - 0.5) ** 2 * 2 - (v - 0.5) ** 2 * 2);
      case 'heightfield': {
        const grid = this.spec.grid ?? [];
        if (grid.length === 0 || grid[0]?.length === 0) return this.baseZ;
        const gb = this.spec.gridBounds ?? [minX, minY, maxX, maxY];
        const gu =
          clamp((x - gb[0]) / Math.max(gb[2] - gb[0], 1e-6), 0, 1) * ((grid[0]?.length ?? 0) - 1);
        const gv = clamp((y - gb[1]) / Math.max(gb[3] - gb[1], 1e-6), 0, 1) * (grid.length - 1);
        const x0 = Math.floor(gu);
        const y0 = Math.floor(gv);
        const x1 = Math.min(x0 + 1, (grid[0]?.length ?? 0) - 1);
        const y1 = Math.min(y0 + 1, grid.length - 1);
        const tx = gu - x0;
        const ty = gv - y0;
        const top = (grid[y0]?.[x0] ?? 0) * (1 - tx) + (grid[y0]?.[x1] ?? 0) * tx;
        const bottom = (grid[y1]?.[x0] ?? 0) * (1 - tx) + (grid[y1]?.[x1] ?? 0) * tx;
        return this.baseZ + top * (1 - ty) + bottom * ty;
      }
      default: // dome
        return this.baseZ + a * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
    }
  }

  gradient(x: number, y: number): [number, number] {
    const e = 0.25;
    return [
      (this.height(x + e, y) - this.height(x - e, y)) / (2 * e),
      (this.height(x, y + e) - this.height(x, y - e)) / (2 * e),
    ];
  }

  slopeDeg(x: number, y: number): number {
    const [gx, gy] = this.gradient(x, y);
    return (Math.atan(Math.hypot(gx, gy)) * 180) / Math.PI;
  }

  normal(x: number, y: number): [number, number, number] {
    const [gx, gy] = this.gradient(x, y);
    const len = Math.hypot(gx, gy, 1);
    return [-gx / len, -gy / len, 1 / len];
  }

  /** Tool-tip Z for the surface point (ball-nose normal compensation). */
  tipZ(x: number, y: number, tool: CadCamTool, leave: number): number {
    const z = this.height(x, y) + leave;
    const ballRadius =
      tool.kind === 'ball-endmill'
        ? tool.diameterMm / 2
        : tool.kind === 'bull-nose'
          ? (tool.cornerRadiusMm ?? 0)
          : 0;
    if (ballRadius <= 0) return z;
    const n = this.normal(x, y);
    return z - ballRadius * (1 - n[2]);
  }
}

export class SurfaceMoves {
  moves: CadCamMove[] = [];
  constructor(
    private readonly ctx: AdvancedCamContext,
    private readonly surface: CamSurfaceModel,
    private readonly polygon: Pt[],
  ) {}

  private rapid(x: number, y: number, z: number, extra?: Partial<CadCamMove>) {
    if (this.moves.length < 60000) this.moves.push({ type: 'rapid', x, y, z, ...extra });
  }
  private feed(x: number, y: number, z: number, extra?: Partial<CadCamMove>) {
    if (this.moves.length < 60000)
      this.moves.push({ type: 'feed', x, y, z, feedMmMin: this.ctx.feed, ...extra });
  }

  /** Cut a sampled path; points outside the boundary break the path. */
  path(
    points: Array<{
      x: number;
      y: number;
      z?: number | undefined;
      extra?: Partial<CadCamMove> | undefined;
    }>,
    options: { closed?: boolean | undefined; zFloor?: number | undefined } = {},
  ) {
    let cutting = false;
    const list = options.closed && points.length > 2 ? [...points, points[0]!] : points;
    for (const point of list) {
      if (!pointInPolygon(point.x, point.y, this.polygon)) {
        if (cutting) {
          const last = this.moves[this.moves.length - 1]!;
          this.rapid(last.x, last.y, this.ctx.safeZ);
          cutting = false;
        }
        continue;
      }
      const z = Math.max(
        point.z ?? this.surface.tipZ(point.x, point.y, this.ctx.tool, this.ctx.leave),
        options.zFloor ?? Number.NEGATIVE_INFINITY,
      );
      if (!cutting) {
        this.rapid(point.x, point.y, this.ctx.safeZ, point.extra);
        this.moves.push({
          type: 'plunge',
          x: point.x,
          y: point.y,
          z,
          feedMmMin: this.ctx.plungeFeed,
          ...point.extra,
        });
        cutting = true;
      } else this.feed(point.x, point.y, z, point.extra);
    }
    if (cutting) {
      const last = this.moves[this.moves.length - 1]!;
      this.rapid(last.x, last.y, this.ctx.safeZ);
    }
  }

  /** Parallel scan rows at `angleDeg`, optionally filtered per sample. */
  rows(
    angleDeg: number,
    stepover: number,
    accept: (x: number, y: number) => boolean,
    zAt?: (x: number, y: number) => number,
  ): { samples: number; accepted: number } {
    const b = this.surface.bounds;
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const diag = Math.hypot(b.maxX - b.minX, b.maxY - b.minY);
    const angle = (angleDeg * Math.PI) / 180;
    const dir: Pt = [Math.cos(angle), Math.sin(angle)];
    const normal: Pt = [-dir[1], dir[0]];
    const step = Math.max(stepover, diag / 160, 0.1);
    const sampleStep = Math.max(step / 2, diag / 240, 0.1);
    let samples = 0;
    let accepted = 0;
    let rowIndex = 0;
    for (let offset = -diag / 2; offset <= diag / 2; offset += step, rowIndex++) {
      const points: Array<{ x: number; y: number; z?: number | undefined }> = [];
      const flip = rowIndex % 2 === 1;
      for (let s = -diag / 2; s <= diag / 2; s += sampleStep) {
        const along = flip ? -s : s;
        const x = cx + normal[0] * offset + dir[0] * along;
        const y = cy + normal[1] * offset + dir[1] * along;
        if (!pointInPolygon(x, y, this.polygon)) continue;
        samples++;
        if (!accept(x, y)) {
          if (points.length > 1) this.path(points);
          points.length = 0;
          continue;
        }
        accepted++;
        points.push({ x, y, z: zAt?.(x, y) });
      }
      if (points.length > 1) this.path(points);
    }
    return { samples, accepted };
  }
}

/** Marching-squares contour segments of the surface at `level`. */
export function contourSegments(
  surface: CamSurfaceModel,
  polygon: Pt[],
  level: number,
  cell: number,
): Array<[Pt, Pt]> {
  const b = surface.bounds;
  const segments: Array<[Pt, Pt]> = [];
  const nx = Math.max(2, Math.min(160, Math.ceil((b.maxX - b.minX) / cell)));
  const ny = Math.max(2, Math.min(160, Math.ceil((b.maxY - b.minY) / cell)));
  const dx = (b.maxX - b.minX) / nx;
  const dy = (b.maxY - b.minY) / ny;
  const value = (i: number, j: number) => surface.height(b.minX + i * dx, b.minY + j * dy) - level;
  const interp = (p: Pt, q: Pt, vp: number, vq: number): Pt => {
    const t = vp / (vp - vq || 1e-9);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const corners: Pt[] = [
        [b.minX + i * dx, b.minY + j * dy],
        [b.minX + (i + 1) * dx, b.minY + j * dy],
        [b.minX + (i + 1) * dx, b.minY + (j + 1) * dy],
        [b.minX + i * dx, b.minY + (j + 1) * dy],
      ];
      const values = [value(i, j), value(i + 1, j), value(i + 1, j + 1), value(i, j + 1)];
      const crossings: Pt[] = [];
      for (let e = 0; e < 4; e++) {
        const next = (e + 1) % 4;
        if (values[e] === 0 || (values[e] ?? 0) * (values[next] ?? 0) < 0)
          crossings.push(interp(corners[e]!, corners[next]!, values[e] ?? 0, values[next] ?? 0));
      }
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const mid: Pt = [
          ((crossings[k]?.[0] ?? 0) + (crossings[k + 1]?.[0] ?? 0)) / 2,
          ((crossings[k]?.[1] ?? 0) + (crossings[k + 1]?.[1] ?? 0)) / 2,
        ];
        if (pointInPolygon(mid[0], mid[1], polygon))
          segments.push([crossings[k]!, crossings[k + 1]!]);
      }
    }
  return segments;
}

/** Chain contour segments into polylines by endpoint proximity. */
export function chainSegments(segments: Array<[Pt, Pt]>, tolerance: number): Pt[][] {
  const remaining = [...segments];
  const chains: Pt[][] = [];
  while (remaining.length > 0) {
    const first = remaining.pop()!;
    const chain: Pt[] = [first[0], first[1]];
    let grew = true;
    while (grew && remaining.length > 0) {
      grew = false;
      const tail = chain[chain.length - 1]!;
      const head = chain[0]!;
      for (let i = 0; i < remaining.length; i++) {
        const [a, b] = remaining[i]!;
        if (Math.hypot(a[0] - tail[0], a[1] - tail[1]) <= tolerance) {
          chain.push(b);
        } else if (Math.hypot(b[0] - tail[0], b[1] - tail[1]) <= tolerance) {
          chain.push(a);
        } else if (Math.hypot(b[0] - head[0], b[1] - head[1]) <= tolerance) {
          chain.unshift(a);
        } else if (Math.hypot(a[0] - head[0], a[1] - head[1]) <= tolerance) {
          chain.unshift(b);
        } else continue;
        remaining.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (chain.length > 1) chains.push(chain);
  }
  return chains;
}

export function axisAngles(axis: [number, number, number]): { aDeg: number; bDeg: number } {
  return {
    aDeg: (Math.atan2(axis[1], axis[2]) * 180) / Math.PI,
    bDeg: (Math.atan2(axis[0], axis[2]) * 180) / Math.PI,
  };
}
