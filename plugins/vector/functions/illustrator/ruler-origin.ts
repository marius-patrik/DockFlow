import type { Vec, VectorDocument } from './model';

/** Ruler origin for the document: global origin or active artboard corner. */
export function rulerOrigin(doc: VectorDocument): Vec {
  if (doc.viewPrefs.globalRulers) return doc.viewPrefs.rulerOrigin;
  const board = doc.artboards.find((b) => b.id === doc.activeArtboardId) ?? doc.artboards[0];
  return board ? { x: board.x, y: board.y } : doc.viewPrefs.rulerOrigin;
}
