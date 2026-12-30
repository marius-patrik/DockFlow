import type { Artboard, VectorDocument } from './model';

export const activeArtboard = (doc: VectorDocument): Artboard =>
  doc.artboards.find((b) => b.id === doc.activeArtboardId) ??
  doc.artboards[0] ?? {
    id: doc.activeArtboardId,
    name: 'Artboard 1',
    x: 0,
    y: 0,
    width: 800,
    height: 600,
  };
