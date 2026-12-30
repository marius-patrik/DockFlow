import type { CadPhysicalMaterial, CadSimulationStudy } from '../../cad-types';
import { num } from './num';
import { selectNodes } from './select-nodes';
import type { Grid } from './simulation-types';

export function applyLoads(
  grid: Grid,
  study: CadSimulationStudy,
  material: CadPhysicalMaterial,
  rhs: Float64Array,
): void {
  const elementVolume = grid.size[0] * grid.size[1] * grid.size[2];
  for (const load of study.loads ?? []) {
    const nodes = selectNodes(grid, load.selector);
    if (nodes.length === 0) continue;
    const vector = load.vector ?? [0, 0, 0];
    if (load.kind === 'force' || load.kind === 'remote-force' || load.kind === 'bearing') {
      // Bearing load distributes with a cosine profile over the face.
      const weights = nodes.map((n) => {
        if (load.kind !== 'bearing') return 1;
        const axis = load.selector.axis ?? 0;
        const centre =
          num(grid.min, axis) +
          ((axis === 0 ? grid.nx : axis === 1 ? grid.ny : grid.nz) * num(grid.size, axis)) / 2;
        return Math.max(
          0.05,
          1 - Math.abs(num(grid.nodePos, n * 3 + axis) - centre) / (num(grid.size, axis) * 4),
        );
      });
      const total = weights.reduce((s, v) => s + v, 0);
      nodes.forEach((n, i) => {
        for (let a = 0; a < 3; a++)
          rhs[n * 3 + a] = num(rhs, n * 3 + a) + (num(vector, a) * num(weights, i)) / total;
      });
    } else if (load.kind === 'pressure') {
      const axis = load.selector.axis ?? 2;
      const sign = load.selector.side === 'max' ? -1 : 1;
      const faceArea =
        num(grid.size, (axis + 1) % 3) *
        num(grid.size, (axis + 2) % 3) *
        (axis === 0 ? grid.ny * grid.nz : axis === 1 ? grid.nx * grid.nz : grid.nx * grid.ny);
      const force = (load.magnitude ?? 0) * faceArea * sign;
      for (const n of nodes) rhs[n * 3 + axis] = num(rhs, n * 3 + axis) + force / nodes.length;
    } else if (load.kind === 'moment') {
      const centre = [0, 1, 2].map(
        (a) => nodes.reduce((s, n) => s + num(grid.nodePos, n * 3 + a), 0) / nodes.length,
      );
      let denom = 0;
      for (const n of nodes) {
        const r = [0, 1, 2].map((a) => num(grid.nodePos, n * 3 + a) - num(centre, a));
        denom += num(r, 0) ** 2 + num(r, 1) ** 2 + num(r, 2) ** 2;
      }
      if (denom <= 0) continue;
      for (const n of nodes) {
        const r = [0, 1, 2].map((a) => num(grid.nodePos, n * 3 + a) - num(centre, a));
        // f = (M × r) / Σ|r|² gives Σ r × f = M for the dominant axis.
        const f = [
          (num(vector, 1) * num(r, 2) - num(vector, 2) * num(r, 1)) / denom,
          (num(vector, 2) * num(r, 0) - num(vector, 0) * num(r, 2)) / denom,
          (num(vector, 0) * num(r, 1) - num(vector, 1) * num(r, 0)) / denom,
        ];
        for (let a = 0; a < 3; a++) rhs[n * 3 + a] = num(rhs, n * 3 + a) + num(f, a);
      }
    } else if (load.kind === 'gravity') {
      const g = load.vector ?? [0, 0, -9.81];
      const massPerElementKg = (material.density * elementVolume) / 1e6;
      for (const element of grid.elements)
        for (const n of element)
          for (let a = 0; a < 3; a++)
            rhs[n * 3 + a] = num(rhs, n * 3 + a) + (massPerElementKg * num(g, a)) / 8;
    }
  }
}
