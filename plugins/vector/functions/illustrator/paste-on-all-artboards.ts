import { activeArtboard } from './active-artboard';
import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import { translateNode, type VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function pasteOnAllArtboards(doc: VectorDocument, nodeIds: string[]): VectorDocument {
  const source = activeArtboard(doc);
  const nodes = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (nodes.length === 0) return doc;
  const next = cloneDoc(doc);
  for (const board of doc.artboards) {
    if (board.id === source.id) continue;
    for (const node of nodes)
      next.nodes.push(
        translateNode(cloneNodeWithNewIds(node), board.x - source.x, board.y - source.y),
      );
  }
  return next;
}
