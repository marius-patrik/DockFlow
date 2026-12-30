import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { normalizeCachedDownloads } from '@dockflow/lib/normalize-cached-downloads';
import type { CachedDownload } from '@dockflow/plugin-music/functions/music-offline';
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
