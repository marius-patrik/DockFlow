import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import { type Artboard, newId, translateNode, type VectorDocument } from './model';
import { nodesOnArtboard } from './nodes-on-artboard';
import { MAX_ARTBOARDS } from './structure';
import { cloneDoc } from './structure-clone-doc';

export function duplicateArtboard(
  doc: VectorDocument,
  id: string,
  options: {
    copyArtwork?: boolean | undefined;
    offset?: { x: number; y: number } | undefined;
  } = {},
): VectorDocument {
  const board = doc.artboards.find((b) => b.id === id);
  if (!board || doc.artboards.length >= MAX_ARTBOARDS) return doc;
  const offset = options.offset ?? { x: board.width + 40, y: 0 };
  const next = cloneDoc(doc);
  const copy: Artboard = {
    ...structuredClone(board),
    id: newId('artboard'),
    name: `${board.name} copy`,
    x: board.x + offset.x,
    y: board.y + offset.y,
  };
  next.artboards.splice(next.artboards.findIndex((b) => b.id === id) + 1, 0, copy);
  if (options.copyArtwork) {
    for (const node of nodesOnArtboard(doc, board)) {
      next.nodes.push(translateNode(cloneNodeWithNewIds(node), offset.x, offset.y));
    }
  }
  next.activeArtboardId = copy.id;
  return next;
}
