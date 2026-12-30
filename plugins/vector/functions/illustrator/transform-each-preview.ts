import type { Rect } from './artboard-view';
import { nodeBounds, type VectorDocument, type VectorNode } from './model';
import type { TransformEachOptions } from './path-ops';
import { transformEach } from './transform-each';

export function transformEachPreview(
  doc: VectorDocument,
  ids: string[],
  options: TransformEachOptions,
): { bounds: Rect[]; nodes: VectorNode[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  const nodes = transformEach(targets, options);
  return { bounds: nodes.map((n) => nodeBounds(n)), nodes };
}
