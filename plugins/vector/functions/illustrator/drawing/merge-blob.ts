import { nodeBounds, type VectorDocument, type VectorNode } from '../model';

/**
 * Blob merge: a new blob overlapping an existing filled path with the
 * same fill joins it as one compound filled node.
 */
export function mergeBlob(
  doc: VectorDocument,
  blob: VectorNode,
): { document: VectorDocument; mergedInto: string | null } {
  if (blob.kind !== 'path')
    return { document: { ...doc, nodes: [...doc.nodes, blob] }, mergedInto: null };
  const blobBounds = nodeBounds(blob);
  const target = [...doc.nodes].reverse().find((n) => {
    if (n.kind !== 'path' || n.locked || !n.visible) return false;
    const b = nodeBounds(n);
    return (
      blobBounds.x < b.x + b.width &&
      blobBounds.x + blobBounds.width > b.x &&
      blobBounds.y < b.y + b.height &&
      blobBounds.y + blobBounds.height > b.y
    );
  });
  if (!target || target.kind !== 'path')
    return { document: { ...doc, nodes: [...doc.nodes, blob] }, mergedInto: null };
  const merged: VectorNode = {
    ...target,
    subpaths: [...target.subpaths, ...blob.subpaths],
  };
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => (n.id === target.id ? merged : n)) },
    mergedInto: target.id,
  };
}
