import type { BlenderGreasePencilStroke, Vec3 } from '../scene-types';

/** Grease Pencil fill flood (§14, salvaged from PR #1559's backup
 * branch): raster flood over the stroke-enclosed region in the XY
 * plane. Pure + deterministic; contract
 * .agents/requirements/blender-grease-pencil.md. A flood that
 * reaches the search bounds reports `leaked` so callers can fail
 * honestly on open boundaries instead of inventing a region. */

export interface GreasePencilFillOptions {
  seed: Vec3;
  /** Extra barrier dilation; bridges small gaps between strokes. */
  threshold?: number | undefined;
  /** Grow the search bounds (and region) outward by this distance. */
  extend?: number | undefined;
  /** Morphological dilation iterations applied to the region. */
  dilate?: number | undefined;
  /** Morphological erosion iterations applied to the region. */
  erode?: number | undefined;
  /** Fill the complement of the enclosed region inside the bounds. */
  invert?: boolean | undefined;
  /** Let the flood pass through low-opacity strokes. */
  transparentAreas?: boolean | undefined;
  /** Ignore layers above the fill layer (handled by the operator). */
  unoccluded?: boolean | undefined;
  /** Bridge gaps up to this radius (leakage fix). */
  leakageFix?: number | undefined;
  cellSize?: number | undefined;
}

export interface GreasePencilFillResult {
  /** Contour polygon (world XY, seed Z), ready as a cyclic stroke. */
  points: Vec3[];
  area: number;
  cellCount: number;
  /** True when the flood reached the search bounds (open region). */
  leaked: boolean;
  cellSize: number;
}

interface FillGrid {
  minX: number;
  minY: number;
  cellSize: number;
  width: number;
  height: number;
}

const clampNum = (value: number | undefined, min: number, max: number, fallback: number) =>
  value !== undefined && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

function segmentDistanceSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

function fillGrid(
  strokes: BlenderGreasePencilStroke[],
  options: GreasePencilFillOptions,
  pad: number,
): FillGrid {
  let minX = options.seed[0];
  let minY = options.seed[1];
  let maxX = options.seed[0];
  let maxY = options.seed[1];
  for (const stroke of strokes) {
    for (const point of stroke.points) {
      minX = Math.min(minX, point.position[0]);
      minY = Math.min(minY, point.position[1]);
      maxX = Math.max(maxX, point.position[0]);
      maxY = Math.max(maxY, point.position[1]);
    }
  }
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;
  const span = Math.max(maxX - minX, maxY - minY, 0.001);
  const cellSize = clampNum(options.cellSize, span / 512, span / 8, span / 160);
  return {
    minX,
    minY,
    cellSize,
    width: Math.max(2, Math.ceil((maxX - minX) / cellSize)),
    height: Math.max(2, Math.ceil((maxY - minY) / cellSize)),
  };
}

/** Mark every cell whose centre is within `radius` of the segment. */
function stampSegment(
  barrier: Uint8Array,
  grid: FillGrid,
  a: [number, number],
  b: [number, number],
  radius: number,
): void {
  const { minX, minY, cellSize, width, height } = grid;
  const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - radius - minX) / cellSize));
  const x1 = Math.min(width - 1, Math.ceil((Math.max(a[0], b[0]) + radius - minX) / cellSize));
  const y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - radius - minY) / cellSize));
  const y1 = Math.min(height - 1, Math.ceil((Math.max(a[1], b[1]) + radius - minY) / cellSize));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cx = minX + (x + 0.5) * cellSize;
      const cy = minY + (y + 0.5) * cellSize;
      if (segmentDistanceSq(cx, cy, a[0], a[1], b[0], b[1]) <= radius * radius) {
        barrier[y * width + x] = 1;
      }
    }
  }
}

function buildBarrier(
  strokes: BlenderGreasePencilStroke[],
  grid: FillGrid,
  options: GreasePencilFillOptions,
  threshold: number,
  leakage: number,
): Uint8Array {
  const barrier = new Uint8Array(grid.width * grid.height);
  for (const stroke of strokes) {
    const meanOpacity =
      stroke.points.reduce((sum, point) => sum + point.opacity, 0) / stroke.points.length;
    if (options.transparentAreas && meanOpacity < 0.5) continue;
    const segments: Array<[number, number]> = [];
    for (let i = 0; i < stroke.points.length - 1; i++) segments.push([i, i + 1]);
    if (stroke.cyclic && stroke.points.length > 2) segments.push([stroke.points.length - 1, 0]);
    if (stroke.points.length === 1) segments.push([0, 0]);
    for (const [ai, bi] of segments) {
      const a = stroke.points[ai] as (typeof stroke.points)[number];
      const b = stroke.points[bi] as (typeof stroke.points)[number];
      const radius = Math.max((a.radius + b.radius) / 2, grid.cellSize * 0.75) + threshold;
      stampSegment(
        barrier,
        grid,
        [a.position[0], a.position[1]],
        [b.position[0], b.position[1]],
        radius,
      );
    }
    if (leakage > 0 && !stroke.cyclic && stroke.points.length > 1) {
      // Leakage fix bridges open stroke ends, not the whole barrier.
      for (const end of [stroke.points[0], stroke.points[stroke.points.length - 1]]) {
        if (!end) continue;
        const centre: [number, number] = [end.position[0], end.position[1]];
        stampSegment(barrier, grid, centre, centre, leakage);
      }
    }
  }
  return barrier;
}

function floodRegion(
  barrier: Uint8Array,
  grid: FillGrid,
  seed: Vec3,
): { region: Uint8Array; leaked: boolean; seedOnBarrier: boolean } {
  const { minX, minY, cellSize, width, height } = grid;
  const seedX = Math.min(width - 1, Math.max(0, Math.floor((seed[0] - minX) / cellSize)));
  const seedY = Math.min(height - 1, Math.max(0, Math.floor((seed[1] - minY) / cellSize)));
  const region = new Uint8Array(width * height);
  if (barrier[seedY * width + seedX]) return { region, leaked: false, seedOnBarrier: true };
  let leaked = false;
  const queue: number[] = [seedY * width + seedX];
  region[seedY * width + seedX] = 1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head] as number;
    const x = cell % width;
    const y = Math.floor(cell / width);
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) leaked = true;
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as Array<[number, number]>) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const index = ny * width + nx;
      if (region[index] || barrier[index]) continue;
      region[index] = 1;
      queue.push(index);
    }
  }
  return { region, leaked, seedOnBarrier: false };
}

function morphRegion(input: Uint8Array, grid: FillGrid, grow: boolean): Uint8Array {
  const { width, height } = grid;
  const output = new Uint8Array(input);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const neighbours = [
        input[index],
        x > 0 ? input[index - 1] : 0,
        x < width - 1 ? input[index + 1] : 0,
        y > 0 ? input[index - width] : 0,
        y < height - 1 ? input[index + width] : 0,
      ];
      output[index] = grow
        ? neighbours.some((value) => value)
          ? 1
          : 0
        : neighbours.every((value) => value)
          ? 1
          : 0;
    }
  }
  return output;
}

/** Longest directed boundary loop of the filled cells, collinear
 * points dropped, as world points at the seed Z. */
function boundaryEdges(filled: Uint8Array, grid: FillGrid): Map<string, Array<[number, number]>> {
  const { width, height } = grid;
  const edges = new Map<string, Array<[number, number]>>();
  const addEdge = (from: [number, number], to: [number, number]) => {
    const key = `${from[0]},${from[1]}`;
    const list = edges.get(key) ?? [];
    list.push(to);
    edges.set(key, list);
  };
  const isFilled = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && filled[y * width + x] === 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isFilled(x, y)) continue;
      if (!isFilled(x, y - 1)) addEdge([x, y], [x + 1, y]);
      if (!isFilled(x + 1, y)) addEdge([x + 1, y], [x + 1, y + 1]);
      if (!isFilled(x, y + 1)) addEdge([x + 1, y + 1], [x, y + 1]);
      if (!isFilled(x - 1, y)) addEdge([x, y + 1], [x, y]);
    }
  }
  return edges;
}

function contourPoints(filled: Uint8Array, grid: FillGrid, seedZ: number): Vec3[] {
  const { minX, minY, cellSize, width, height } = grid;
  const edges = boundaryEdges(filled, grid);
  let bestLoop: Array<[number, number]> = [];
  const visited = new Set<string>();
  for (const startKey of edges.keys()) {
    if (visited.has(startKey)) continue;
    const [sx, sy] = startKey.split(',').map(Number) as [number, number];
    const loop: Array<[number, number]> = [[sx, sy]];
    let current: [number, number] = [sx, sy];
    for (let guard = 0; guard < width * height * 4; guard++) {
      visited.add(`${current[0]},${current[1]}`);
      const nexts = edges.get(`${current[0]},${current[1]}`) ?? [];
      const next = nexts.find(
        (candidate) => !(candidate[0] === sx && candidate[1] === sy) || loop.length > 2,
      );
      if (!next || (next[0] === sx && next[1] === sy)) break;
      loop.push(next);
      current = next;
    }
    if (loop.length > bestLoop.length) bestLoop = loop;
  }
  return bestLoop
    .filter((point, index) => {
      const prev = bestLoop[(index + bestLoop.length - 1) % bestLoop.length] as [number, number];
      const next = bestLoop[(index + 1) % bestLoop.length] as [number, number];
      return !(
        (prev[0] === point[0] && point[0] === next[0]) ||
        (prev[1] === point[1] && point[1] === next[1])
      );
    })
    .map(([x, y]): Vec3 => [minX + x * cellSize, minY + y * cellSize, seedZ]);
}

export function floodFillGreasePencilRegion(
  strokes: BlenderGreasePencilStroke[],
  options: GreasePencilFillOptions,
): GreasePencilFillResult {
  const visible = strokes.filter((stroke) => stroke.points.length > 0);
  if (visible.length === 0) throw new Error('Fill needs at least one stroke');
  const threshold = clampNum(options.threshold, 0, 10, 0);
  const extend = clampNum(options.extend, 0, 100, 0);
  const leakage = clampNum(options.leakageFix, 0, 10, 0);
  const grid = fillGrid(visible, options, extend + leakage + threshold + 0.25);
  const barrier = buildBarrier(visible, grid, options, threshold, leakage);
  const { region, seedOnBarrier, leaked: floodLeaked } = floodRegion(barrier, grid, options.seed);
  let leaked = floodLeaked;
  if (seedOnBarrier) {
    // Seed sits on a stroke: the enclosed region is empty.
    return { points: [], area: 0, cellCount: 0, leaked: false, cellSize: grid.cellSize };
  }
  let filled: Uint8Array = region;
  if (options.invert) {
    filled = new Uint8Array(grid.width * grid.height);
    for (let i = 0; i < filled.length; i++) {
      if (!region[i] && !barrier[i]) filled[i] = 1;
    }
    leaked = false;
  }
  for (let i = 0; i < Math.round(clampNum(options.dilate, 0, 64, 0)); i++) {
    filled = morphRegion(filled, grid, true);
  }
  for (let i = 0; i < Math.round(clampNum(options.erode, 0, 64, 0)); i++) {
    filled = morphRegion(filled, grid, false);
  }
  let cellCount = 0;
  for (const value of filled) if (value) cellCount++;
  if (cellCount === 0) {
    return { points: [], area: 0, cellCount: 0, leaked, cellSize: grid.cellSize };
  }
  return {
    points: contourPoints(filled, grid, options.seed[2]),
    area: cellCount * grid.cellSize * grid.cellSize,
    cellCount,
    leaked,
    cellSize: grid.cellSize,
  };
}
