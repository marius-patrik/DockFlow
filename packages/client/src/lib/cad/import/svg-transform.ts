import type { SvgMatrix } from './sketch-import-types';
import { svgMultiply } from './svg-multiply';

export function svgTransform(raw: string | undefined): SvgMatrix {
  let matrix: SvgMatrix = [1, 0, 0, 1, 0, 0];
  if (!raw) return matrix;
  for (const match of raw.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const args = (match[2] ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    const [a = 0, b = 0, c = 0] = args;
    let step: SvgMatrix = [1, 0, 0, 1, 0, 0];
    if (match[1] === 'translate') step = [1, 0, 0, 1, a, b];
    else if (match[1] === 'scale') step = [a, 0, 0, args.length > 1 ? b : a, 0, 0];
    else if (match[1] === 'rotate') {
      const radians = (a * Math.PI) / 180;
      const rotation: SvgMatrix = [
        Math.cos(radians),
        Math.sin(radians),
        -Math.sin(radians),
        Math.cos(radians),
        0,
        0,
      ];
      step =
        args.length >= 3
          ? svgMultiply(svgMultiply([1, 0, 0, 1, b, c], rotation), [1, 0, 0, 1, -b, -c])
          : rotation;
    } else if (match[1] === 'matrix' && args.length === 6) {
      step = args as SvgMatrix;
    }
    matrix = svgMultiply(matrix, step);
  }
  return matrix;
}
