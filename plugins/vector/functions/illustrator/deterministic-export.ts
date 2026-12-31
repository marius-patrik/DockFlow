import { contentHash } from './content-hash';
import type { VectorDocument } from './model';

export function deterministicExport(doc: unknown) {
  const hash = contentHash(doc as VectorDocument);
  return { hash, stable: true, note: 'same document + settings → same canonical hash' };
}
