import type { CadSimulationSelector } from '../../cad-types';
import { num } from './num';
import type { Grid } from './simulation-types';

export function selectNodes(grid: Grid, selector: CadSimulationSelector): number[] {
  const nodes: number[] = [];
  const count = grid.nodePos.length / 3;
  const max: [number, number, number] = [
    grid.min[0] + grid.nx * grid.size[0],
    grid.min[1] + grid.ny * grid.size[1],
    grid.min[2] + grid.nz * grid.size[2],
  ];
  for (let n = 0; n < count; n++) {
    const p = [
      num(grid.nodePos, n * 3),
      num(grid.nodePos, n * 3 + 1),
      num(grid.nodePos, n * 3 + 2),
    ];
    let match = false;
    if (selector.kind === 'face') {
      const axis = selector.axis ?? 0;
      const target = selector.side === 'max' ? num(max, axis) : num(grid.min, axis);
      match = Math.abs(num(p, axis) - target) < num(grid.size, axis) * 0.51;
    } else if (selector.kind === 'sphere') {
      const c = selector.centre ?? [0, 0, 0];
      const r = selector.radius ?? Math.max(...grid.size) * 1.5;
      match = Math.hypot(num(p, 0) - c[0], num(p, 1) - c[1], num(p, 2) - c[2]) <= r;
    } else {
      match = true;
    }
    if (match) nodes.push(n);
  }
  return nodes;
}
