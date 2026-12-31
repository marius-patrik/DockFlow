import type { VectorNode } from './model';
import { multiplyMatrix } from './multiply-matrix';
import { nodeCentre } from './node-centre';
import type { TransformEachOptions } from './path-ops';
import { rotateMatrix } from './rotate-matrix';
import { scaleMatrix } from './scale-matrix';
import { transformNode } from './transform-node';
import { translateMatrix } from './translate-matrix';

/** Transform Each: same transform about every object's own centre. */
export function transformEach(nodes: VectorNode[], options: TransformEachOptions): VectorNode[] {
  let seed = options.seed ?? 1;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  return nodes.map((node) => {
    const factor = options.random ? rand() : 1;
    const centre = nodeCentre(node);
    let m = translateMatrix((options.dx ?? 0) * factor, (options.dy ?? 0) * factor);
    m = multiplyMatrix(
      m,
      rotateMatrix((options.rotate ?? 0) * factor, {
        x: centre.x + (options.dx ?? 0) * factor,
        y: centre.y + (options.dy ?? 0) * factor,
      }),
    );
    const sx = ((options.scaleX ?? 100) / 100) ** factor * (options.reflectX ? -1 : 1);
    const sy = ((options.scaleY ?? 100) / 100) ** factor * (options.reflectY ? -1 : 1);
    m = multiplyMatrix(m, scaleMatrix(sx, sy, centre));
    return transformNode(node, m);
  });
}
