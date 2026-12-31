import type { VectorDocument } from './model';

export const cloneDoc = (doc: VectorDocument): VectorDocument => structuredClone(doc);
