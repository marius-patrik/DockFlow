import type { CadGenerativeManufacturing } from '../cad-types';
import type { Vec3 } from './generative';
import { clamp } from './generative-clamp';
import { gridIndex } from './generative-grid-index';

function dominantAxis(direction: Vec3 | undefined, fallback: Vec3): { axis: number; sign: number } {
  const d = direction ?? fallback;
  let axis = 0;
  for (let a = 1; a < 3; a++) if (Math.abs(d[a] ?? 0) > Math.abs(d[axis] ?? 0)) axis = a;
  return { axis, sign: (d[axis] ?? 0) < 0 ? -1 : 1 };
}

/** Manufacturing sensitivity filter; returns penalised sensitivities. */
export function manufacturingFilter(
  manufacturing: CadGenerativeManufacturing,
  densities: number[],
  sensitivities: number[],
  centres: number[],
  size: Vec3,
): number[] {
  const grid = gridIndex(centres, size);
  const out = [...sensitivities];
  const at = (coord: [number, number, number]) => grid.byCoord.get(coord.join(','));
  const shifted = (e: number, axis: number, delta: number, lateral: [number, number] = [0, 0]) => {
    const coord = [...grid.coords[e]!] as [number, number, number];
    coord[axis] = (coord[axis] ?? 0) + delta;
    const [other0 = 0, other1 = 1] = [0, 1, 2].filter((a) => a !== axis);
    coord[other0] = (coord[other0] ?? 0) + lateral[0];
    coord[other1] = (coord[other1] ?? 0) + lateral[1];
    return at(coord);
  };

  if (manufacturing.method === 'additive') {
    const { axis, sign } = dominantAxis(manufacturing.direction, [0, 0, 1]);
    const overhang = clamp(manufacturing.overhangAngleDeg ?? 45, 0, 90);
    const lateralReach = overhang >= 30 ? 1 : 0;
    for (let e = 0; e < densities.length; e++) {
      const layer =
        sign > 0
          ? grid.coords[e]![axis]!
          : (grid.counts[axis] ?? 0) - 1 - (grid.coords[e]?.[axis] ?? 0);
      if (layer === 0) continue;
      let support = 0;
      for (let u = -lateralReach; u <= lateralReach; u++)
        for (let v = -lateralReach; v <= lateralReach; v++) {
          const below = shifted(e, axis, -sign, [u, v]);
          if (below !== undefined) support = Math.max(support, densities[below] ?? 0);
        }
      if (support < 0.3) out[e] = (out[e] ?? 0) * 0.15;
    }
  } else if (manufacturing.method === 'casting' || manufacturing.method === 'die-casting') {
    const { axis, sign } = dominantAxis(manufacturing.direction, [0, 0, 1]);
    for (let e = 0; e < densities.length; e++) {
      // No undercut: material above a void along draw cannot release.
      const below = shifted(e, axis, -sign);
      if (below !== undefined && (densities[below] ?? 0) < 0.3) out[e] = (out[e] ?? 0) * 0.1;
    }
  } else if (manufacturing.method === 'milling-3axis' || manufacturing.method === 'milling-5axis') {
    const accesses = manufacturing.toolAccessDirections?.length
      ? manufacturing.toolAccessDirections
      : manufacturing.method === 'milling-3axis'
        ? [[0, 0, 1] as Vec3]
        : ([
            [0, 0, 1],
            [0, 0, -1],
            [1, 0, 0],
            [-1, 0, 0],
            [0, 1, 0],
            [0, -1, 0],
          ] as Vec3[]);
    for (let e = 0; e < densities.length; e++) {
      let reachable = false;
      for (const access of accesses) {
        const { axis, sign } = dominantAxis(access, [0, 0, 1]);
        let blocked = false;
        for (let step = 1; step < (grid.counts[axis] ?? 0); step++) {
          const next = shifted(e, axis, sign * step);
          if (next === undefined) break;
          if ((densities[next] ?? 0) > 0.7) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          reachable = true;
          break;
        }
      }
      if (!reachable) out[e] = (out[e] ?? 0) * 0.1;
    }
    // Minimum tool radius: sensitivity smoothing over that radius.
    const radiusCells = Math.max(
      0,
      Math.round((manufacturing.minToolRadiusMm ?? 0) / Math.max(Math.min(...size), 1e-9)),
    );
    if (radiusCells > 0) {
      const smoothed = [...out];
      for (let e = 0; e < densities.length; e++) {
        let sum = 0;
        let count = 0;
        for (let dx = -radiusCells; dx <= radiusCells; dx++)
          for (let dy = -radiusCells; dy <= radiusCells; dy++)
            for (let dz = -radiusCells; dz <= radiusCells; dz++) {
              const n = at([
                (grid.coords[e]?.[0] ?? 0) + dx,
                (grid.coords[e]?.[1] ?? 0) + dy,
                (grid.coords[e]?.[2] ?? 0) + dz,
              ]);
              if (n !== undefined) {
                sum += out[n] ?? 0;
                count++;
              }
            }
        if (count) smoothed[e] = sum / count;
      }
      return smoothed;
    }
  }
  return out;
}
