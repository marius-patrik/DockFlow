import type { VectorDocument } from './model';
import { mapNodes } from './selection-map-nodes';

export const unlockAll = (doc: VectorDocument): VectorDocument =>
  mapNodes({ ...doc, layers: doc.layers.map((l) => ({ ...l, locked: l.template })) }, (n) =>
    n.locked ? { ...n, locked: false } : n,
  );
