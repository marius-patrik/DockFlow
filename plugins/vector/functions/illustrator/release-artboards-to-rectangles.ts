import { boundsOf } from './bounds-of';
import { defaultAppearance, newId, type VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

/** Release: every board becomes a rectangle node; one canvas board remains. */
export function releaseArtboardsToRectangles(doc: VectorDocument): VectorDocument {
  const next = cloneDoc(doc);
  for (const board of doc.artboards) {
    next.nodes.push({
      kind: 'shape',
      id: newId('shape'),
      name: board.name,
      shape: 'rect',
      x: board.x,
      y: board.y,
      width: board.width,
      height: board.height,
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
      layerId: next.activeLayerId,
    });
  }
  const bounds = boundsOf(next.nodes) ?? { x: 0, y: 0, width: 800, height: 600 };
  const remainingBoard = { id: newId('artboard'), name: 'Artboard 1', ...bounds };
  next.artboards = [remainingBoard];
  next.activeArtboardId = remainingBoard.id;
  return next;
}
