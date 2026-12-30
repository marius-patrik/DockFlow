import type { SvgMatrix } from './sketch-import-types';

export function svgPoint(matrix: SvgMatrix, x: number, y: number): [number, number] {
  return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
}
