import type { OfflineScopeKind } from './music-offline';

export function collectionRef(kind: OfflineScopeKind, key: string): string {
  return `${kind}:${key}`;
}
