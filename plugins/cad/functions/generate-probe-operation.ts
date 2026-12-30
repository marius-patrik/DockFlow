import type { CadCamMove, CadCamOperation } from '../cad-types';
import {
  type AdvancedCamContext,
  type AdvancedCamOutput,
  CamSurfaceModel,
  geometryBounds,
} from './cam-surface';
import { clamp } from './cam-turning-clamp';

/** Probing cycles: surface touch, edge find, bore centre. */
export function generateProbeOperation(
  op: CadCamOperation,
  ctx: AdvancedCamContext,
): AdvancedCamOutput {
  const warnings: string[] = [];
  const kind = op.probeKind ?? 'surface';
  const approach = clamp(op.probeApproachMm ?? 5, 0.5, 100);
  const surface = new CamSurfaceModel(op, ctx);
  const bounds = geometryBounds(op.geometry, ctx.stock);
  const moves: CadCamMove[] = [];
  const points: Array<[number, number, number]> = [];
  const macros: string[] = [];
  const probeFeed = Math.min(ctx.feed, 300);

  const touch = (x: number, y: number, z: number, macro: string) => {
    moves.push({ type: 'rapid', x, y, z: z + approach });
    moves.push({ type: 'feed', x, y, z, feedMmMin: probeFeed });
    moves.push({ type: 'rapid', x, y, z: z + approach });
    points.push([x, y, z]);
    macros.push(macro);
  };

  if (kind === 'surface') {
    const samples =
      op.geometry.kind === 'points'
        ? op.geometry.points
        : ([
            [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2],
            [bounds.minX + 2, bounds.minY + 2],
            [bounds.maxX - 2, bounds.minY + 2],
            [bounds.minX + 2, bounds.maxY - 2],
            [bounds.maxX - 2, bounds.maxY - 2],
          ] as Array<[number, number]>);
    for (const [x, y] of samples) {
      const z = surface.height(x, y);
      touch(x, y, z, `G65 P9811 Z${z.toFixed(3)}`);
    }
  } else if (kind === 'edge') {
    const y = (bounds.minY + bounds.maxY) / 2;
    const z = ctx.topZ - ctx.depth / 2;
    for (const [x, dir] of [
      [bounds.minX, -1],
      [bounds.maxX, 1],
    ] as Array<[number, number]>) {
      moves.push({ type: 'rapid', x: x + dir * approach, y, z });
      moves.push({ type: 'feed', x, y, z, feedMmMin: probeFeed });
      moves.push({ type: 'rapid', x: x + dir * approach, y, z });
      points.push([x, y, z]);
      macros.push(`G65 P9812 X${x.toFixed(3)}`);
    }
  } else {
    const cx = op.geometry.kind === 'circle' ? op.geometry.cx : (bounds.minX + bounds.maxX) / 2;
    const cy = op.geometry.kind === 'circle' ? op.geometry.cy : (bounds.minY + bounds.maxY) / 2;
    const radius =
      op.geometry.kind === 'circle'
        ? op.geometry.radius
        : Math.min(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2;
    const z = ctx.topZ - ctx.depth / 2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      moves.push({ type: 'rapid', x: cx, y: cy, z: z + approach });
      moves.push({ type: 'rapid', x: cx, y: cy, z });
      moves.push({ type: 'feed', x, y, z, feedMmMin: probeFeed });
      moves.push({ type: 'rapid', x: cx, y: cy, z });
      points.push([x, y, z]);
    }
    macros.push(`G65 P9814 D${(radius * 2).toFixed(3)}`);
    moves.push({ type: 'rapid', x: cx, y: cy, z: z + approach });
  }

  return {
    moves,
    warnings,
    metrics: { touchPoints: points.length },
    probe: { kind, points, macros },
  };
}
