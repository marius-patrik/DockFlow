/**
 * Clipper2 boolean geometry shared by the vector pathfinder
 * (.agents/requirements/illustrator-editor.md slice 3, parity §6) and
 * the PCB zone fill: the Ring/ClipperLike contract plus the
 * Pathfinder boolean set over Clipper2 WASM. Lives in lib so neither
 * plugin imports the other (plugin→plugin edges stay zero); the
 * server router loads the WASM and wraps this as the
 * `illustrator.pathfinder` MCP tool.
 */
export type Ring = [number, number][];
export interface ClipperLike {
  PathsD: new () => {
    push_back(p: unknown): void;
    size(): number;
    get(i: number): { size(): number; get(j: number): { x: number; y: number } };
  };
  PathD: new () => { push_back(p: unknown): void };
  PointD: new (x: number, y: number, z: number) => unknown;
  FillRule: { NonZero: unknown };
  UnionD(a: unknown, b: unknown, fill: unknown, precision: number): object;
  IntersectD(a: unknown, b: unknown, fill: unknown, precision: number): object;
  DifferenceD(a: unknown, b: unknown, fill: unknown, precision: number): object;
  XorD(a: unknown, b: unknown, fill: unknown, precision: number): object;
}
export function toClipperPaths(c: ClipperLike, rings: Ring[]) {
  const paths = new c.PathsD();
  for (const ring of rings) {
    const path = new c.PathD();
    for (const [x, y] of ring) path.push_back(new c.PointD(x, y, 0));
    paths.push_back(path);
  }
  return paths;
}
export function fromClipperPaths(paths: {
  size(): number;
  get(i: number): { size(): number; get(j: number): { x: number; y: number } };
}): Ring[] {
  const rings: Ring[] = [];
  for (let i = 0; i < paths.size(); i++) {
    const path = paths.get(i);
    const ring: Ring = [];
    for (let j = 0; j < path.size(); j++) {
      const p = path.get(j);
      ring.push([p.x, p.y]);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}
type BoolOp = 'union' | 'intersect' | 'difference' | 'xor';

const ringArea = (ring: Ring): number => {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1 = 0, y1 = 0] = ring[i] ?? [];
    const [x2 = 0, y2 = 0] = ring[(i + 1) % ring.length] ?? [];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
};

/**
 * Boolean robustness (§6): drop duplicate/coincident points and
 * zero-area sliver rings before Clipper2 sees them; self-intersecting
 * and hole rings keep their meaning through the boolean.
 */
export function sanitizeRing(ring: Ring, epsilon = 1e-9): Ring {
  const points: Ring = [];
  for (const point of ring) {
    const last = points[points.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > epsilon) {
      points.push(point);
    }
  }
  while (points.length > 1) {
    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    if (!firstPoint || !lastPoint) break;
    if (Math.hypot(firstPoint[0] - lastPoint[0], firstPoint[1] - lastPoint[1]) > epsilon) break;
    points.pop();
  }
  if (points.length < 3) return [];
  // Signed area cancels on self-intersecting (bowtie) rings, so sliver
  // detection uses the bounding box: collinear rings have none.
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const bboxArea = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  return bboxArea > epsilon && (Math.abs(ringArea(points)) > epsilon || bboxArea > 1) ? points : [];
}

export const sanitizeRings = (rings: Ring[], epsilon = 1e-9): Ring[] =>
  rings.map((ring) => sanitizeRing(ring, epsilon)).filter((ring) => ring.length >= 3);

export function boolRings(c: ClipperLike, op: BoolOp, subjectIn: Ring[], clipIn: Ring[]): Ring[] {
  const subject = sanitizeRings(subjectIn);
  const clip = sanitizeRings(clipIn);
  if (subject.length === 0) return op === 'union' || op === 'xor' ? clip : [];
  if (clip.length === 0) return op === 'intersect' ? [] : subject;
  const fn = { union: c.UnionD, intersect: c.IntersectD, difference: c.DifferenceD, xor: c.XorD }[
    op
  ];
  return fromClipperPaths(
    fn.call(c, toClipperPaths(c, subject), toClipperPaths(c, clip), c.FillRule.NonZero, 3) as never,
  );
}
export interface PathfinderPiece {
  rings: Ring[];
  /** Index of the operand whose appearance the piece carries. */
  operand: number;
}
/**
 * Full Pathfinder set (parity §6). Operands are bottom-to-top (front =
 * last). Divide/trim/merge/crop/outline return one piece per resulting
 * face with the operand index whose appearance it inherits.
 */
export function pathfinder(
  c: ClipperLike,
  op: string,
  operands: Ring[][],
  groupKeys: string[] = [],
): PathfinderPiece[] {
  const front = operands.length - 1;
  const unionAll = operands.reduce<Ring[]>((acc, rings) => boolRings(c, 'union', acc, rings), []);
  switch (op) {
    case 'unite':
      return [{ rings: unionAll, operand: front }];
    case 'minusFront': {
      const rest = operands
        .slice(0, front)
        .reduce<Ring[]>((acc, rings) => boolRings(c, 'union', acc, rings), []);
      return [{ rings: boolRings(c, 'difference', rest, operands[front] ?? []), operand: 0 }];
    }
    case 'minusBack': {
      const rest = operands
        .slice(1)
        .reduce<Ring[]>((acc, rings) => boolRings(c, 'union', acc, rings), []);
      return [{ rings: boolRings(c, 'difference', rest, operands[0] ?? []), operand: front }];
    }
    case 'intersect': {
      const rings = operands.reduce<Ring[]>(
        (acc, r) => boolRings(c, 'intersect', acc, r),
        operands[0] ?? [],
      );
      return [{ rings, operand: front }];
    }
    case 'exclude': {
      const rings = operands.reduce<Ring[]>((acc, r) => boolRings(c, 'xor', acc, r), []);
      return [{ rings, operand: front }];
    }
    case 'crop':
      return operands.slice(0, front).map((rings, i) => ({
        rings: boolRings(c, 'intersect', rings, operands[front] ?? []),
        operand: i,
      }));
    case 'trim':
      // Each operand keeps only the part not covered by anything above it.
      return operands.map((rings, i) => {
        const above = operands
          .slice(i + 1)
          .reduce<Ring[]>((acc, r) => boolRings(c, 'union', acc, r), []);
        return { rings: boolRings(c, 'difference', rings, above), operand: i };
      });
    case 'merge': {
      // Trim overlaps, then unite pieces sharing a group key (fill colour).
      const trimmed = pathfinder(c, 'trim', operands, groupKeys);
      const byKey = new Map<string, PathfinderPiece>();
      trimmed.forEach((piece, i) => {
        const key = groupKeys[i] ?? `operand-${i}`;
        const existing = byKey.get(key);
        if (existing) existing.rings = boolRings(c, 'union', existing.rings, piece.rings);
        else byKey.set(key, { rings: piece.rings, operand: piece.operand });
      });
      return [...byKey.values()];
    }
    case 'divide':
    case 'outline': {
      // Split every face by each successive operand; a face's appearance
      // comes from the topmost operand covering it.
      let pieces: PathfinderPiece[] = operands[0] ? [{ rings: operands[0], operand: 0 }] : [];
      for (let i = 1; i < operands.length; i++) {
        const next: PathfinderPiece[] = [];
        let covered: Ring[] = [];
        for (const piece of pieces) {
          const inside = boolRings(c, 'intersect', piece.rings, operands[i] ?? []);
          const outside = boolRings(c, 'difference', piece.rings, operands[i] ?? []);
          if (outside.length) next.push({ rings: outside, operand: piece.operand });
          if (inside.length) {
            next.push({ rings: inside, operand: i });
            covered = boolRings(c, 'union', covered, inside);
          }
        }
        const remainder = boolRings(c, 'difference', operands[i] ?? [], covered);
        if (remainder.length) next.push({ rings: remainder, operand: i });
        pieces = next;
      }
      // One piece per face ring so each is independently selectable.
      return pieces.flatMap((piece) =>
        piece.rings.map((ring) => ({ rings: [ring], operand: piece.operand })),
      );
    }
    default:
      throw new Error(`Unknown pathfinder op ${op}`);
  }
}
