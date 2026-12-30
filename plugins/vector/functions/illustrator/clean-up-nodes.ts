import type { VectorNode } from './model';

/** Clean up: drop stray single-anchor subpaths and unpainted nodes. */
export function cleanUpNodes(nodes: VectorNode[]): VectorNode[] {
  return nodes.filter((node) => {
    const painted = node.appearance.items.some((i) => i.visible && i.paint.type !== 'none');
    if (!painted) return false;
    if (node.kind === 'path') {
      return node.subpaths.some((sp) => sp.anchors.length >= 2);
    }
    return true;
  });
}
