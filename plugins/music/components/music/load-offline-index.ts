import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { CachedDownload } from '@/lib/music-offline';
import { normalizeCachedDownloads } from '@/lib/normalize-cached-downloads';
import { indexKey } from './music-offline-cache-index-key';

export function loadOfflineIndex(): CachedDownload[] {
  try {
    return normalizeCachedDownloads(JSON.parse(readScopedMirror(indexKey()) ?? '[]'));
  } catch (error) {
    ignoreCaughtError(
      'read music offline index',
      error,
      'an unreadable offline index reads as empty',
    );
    return [];
  }
}
