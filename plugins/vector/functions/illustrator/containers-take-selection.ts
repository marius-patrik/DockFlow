import type { VectorDocument, VectorNode } from './model';

export function takeSelection(
  doc: VectorDocument,
  ids: string[],
): { selected: VectorNode[]; rest: VectorNode[]; index: number } {
  const selected = doc.nodes.filter((node) => ids.includes(node.id));
  const rest = doc.nodes.filter((node) => !ids.includes(node.id));
  const index = Math.max(
    0,
    doc.nodes.findIndex((node) => ids.includes(node.id)),
  );
  return { selected, rest, index };
}
