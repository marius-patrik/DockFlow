import type { RecoverySnapshot } from './lifecycle';
import { normalizeDocument } from './model';

export function normalizeRecovery(input: unknown): RecoverySnapshot | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Partial<RecoverySnapshot>;
  if (typeof raw.savedAt !== 'number' || !raw.document) return null;
  return {
    name: typeof raw.name === 'string' ? raw.name : 'Recovered document',
    savedAt: raw.savedAt,
    document: normalizeDocument(raw.document),
  };
}
