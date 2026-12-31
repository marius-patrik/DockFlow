import { mergeLayers } from './merge-layers';
import type { VectorDocument } from './model';

export const flattenArtwork = (doc: VectorDocument): VectorDocument =>
  mergeLayers(
    doc,
    doc.layers.map((l) => l.id),
  );
