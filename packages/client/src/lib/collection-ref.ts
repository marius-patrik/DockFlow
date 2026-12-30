import type { OfflineScopeKind } from '@dockflow/plugin-music/functions/music-offline';

export function collectionRef(kind: OfflineScopeKind, key: string): string {
  return `${kind}:${key}`;
}
