import { num } from './num';
import { SIGNS } from './simulation-types';

export function shapeDerivatives(
  xi: [number, number, number],
  size: [number, number, number],
): Array<[number, number, number]> {
  // dN/dx per node: [8][3]
  return SIGNS.map(([sx, sy, sz]) => [
    (sx * (1 + sy * num(xi, 1)) * (1 + sz * num(xi, 2))) / 4 / size[0],
    ((1 + sx * num(xi, 0)) * sy * (1 + sz * num(xi, 2))) / 4 / size[1],
    ((1 + sx * num(xi, 0)) * (1 + sy * num(xi, 1)) * sz) / 4 / size[2],
  ]);
}
