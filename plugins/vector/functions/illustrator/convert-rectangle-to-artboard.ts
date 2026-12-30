import { type Artboard, newId, type VectorDocument } from './model';
import { MAX_ARTBOARDS } from './structure';
import { cloneDoc } from './structure-clone-doc';

export function convertRectangleToArtboard(doc: VectorDocument, nodeId: string): VectorDocument {
  const node = doc.nodes.find((n) => n.id === nodeId && n.kind === 'shape' && n.shape === 'rect');
  if (node?.kind !== 'shape' || doc.artboards.length >= MAX_ARTBOARDS) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.filter((n) => n.id !== nodeId);
  const board: Artboard = {
    id: newId('artboard'),
    name: node.name,
    x: node.x,
    y: node.y,
    width: Math.abs(node.width),
    height: Math.abs(node.height),
  };
  next.artboards.push(board);
  next.activeArtboardId = board.id;
  return next;
}
