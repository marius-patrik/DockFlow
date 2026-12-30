import type { VectorDocument } from './model';
import { mapNodes } from './selection-map-nodes';

export const showAll = (doc: VectorDocument): VectorDocument =>
  mapNodes({ ...doc, layers: doc.layers.map((l) => ({ ...l, visible: true })) }, (n) =>
    n.visible ? n : { ...n, visible: true },
  );
