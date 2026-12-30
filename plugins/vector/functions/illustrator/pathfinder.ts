import { boolRings } from './bool-rings';

/**
 * Clipper2 boolean geometry shared by the vector pathfinder
 * (.agents/notes/plans/illustrator-editor.md slice 3, parity §6) and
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

export type BoolOp = 'union' | 'intersect' | 'difference' | 'xor';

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
