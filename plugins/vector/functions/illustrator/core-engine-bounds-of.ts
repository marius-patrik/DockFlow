import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { Rect } from './core-engine';
import { num } from './core-engine-num';
import { nodeBounds, type VectorNode } from './model';

export const boundsOf = (node: VectorNode): Rect => {
  try {
    const b = nodeBounds(node);
    return {
      x: num(b.x),
      y: num(b.y),
      width: Math.abs(num(b.width)),
      height: Math.abs(num(b.height)),
    };
  } catch (error) {
    ignoreCaughtError(
      'compute node bounds',
      error,
      'a node without readable bounds contributes zero-size bounds',
    );
    return { x: 0, y: 0, width: 0, height: 0 };
  }
};
