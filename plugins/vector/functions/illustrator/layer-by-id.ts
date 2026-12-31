import type { LayerDef, VectorDocument } from './model';

// ---------------------------------------------------------------- layers
export const layerById = (doc: VectorDocument, id?: string): LayerDef | undefined =>
  doc.layers.find((l) => l.id === id);
