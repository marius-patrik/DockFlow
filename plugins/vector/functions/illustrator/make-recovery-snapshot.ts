import type { RecoverySnapshot } from './lifecycle';
import { normalizeDocument, type VectorDocument } from './model';

export function makeRecoverySnapshot(doc: VectorDocument, now = Date.now()): RecoverySnapshot {
  return { name: doc.name, savedAt: now, document: normalizeDocument(structuredClone(doc)) };
}
