import type { Rect } from './core-engine';
import { boundsOf } from './core-engine-bounds-of';
import { flattenNodes } from './core-engine-flatten-nodes';
import { num } from './core-engine-num';

export function queryRect(doc: unknown, rect: Rect): string[] {
  const r = {
    x: num(rect?.x),
    y: num(rect?.y),
    width: Math.abs(num(rect?.width)),
    height: Math.abs(num(rect?.height)),
  };
  return flattenNodes(doc)
    .filter((f) => {
      const b = boundsOf(f.node);
      return (
        b.x <= r.x + r.width &&
        b.x + b.width >= r.x &&
        b.y <= r.y + r.height &&
        b.y + b.height >= r.y
      );
    })
    .map((f) => f.id);
}
