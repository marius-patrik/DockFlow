import type { DbTarget } from './backup-core';
import { targetFingerprint } from './target-fingerprint';

export function describeTarget(t: DbTarget): string {
  return `${t.user}@${targetFingerprint(t)}`;
}
