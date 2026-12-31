import type { OfflineScopeKind } from '@dockflow/lib/music/music-offline';

export function collectionRef(kind: OfflineScopeKind, key: string): string {
  return `${kind}:${key}`;
}
