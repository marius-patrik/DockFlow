import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import type { CachedDownload } from '@/lib/music-offline';
import { indexKey } from './music-offline-cache-index-key';

export function saveOfflineIndex(downloads: CachedDownload[]): void {
  writeScopedMirror(indexKey(), JSON.stringify(downloads));
}
