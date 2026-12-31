import type { VectorDocument } from './model';
import { symbolInstanceCount } from './symbol-instance-count';

export function deleteUnusedSymbols(doc: VectorDocument): VectorDocument {
  return {
    ...doc,
    symbols: doc.symbols.filter((s) => symbolInstanceCount(doc, s.id) > 0),
  };
}
