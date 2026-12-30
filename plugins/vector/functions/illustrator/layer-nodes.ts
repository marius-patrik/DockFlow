import type { VectorDocument, VectorNode } from './model';

export const layerNodes = (doc: VectorDocument, layerId: string): VectorNode[] =>
  doc.nodes.filter((n) => (n.layerId ?? doc.activeLayerId) === layerId);
