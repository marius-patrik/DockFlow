import {
  OFFLINE_QUALITIES,
  type OfflineQuality,
} from '@dockflow/plugin-music/functions/music-offline';

export function isOfflineQuality(value: unknown): value is OfflineQuality {
  return typeof value === 'string' && (OFFLINE_QUALITIES as readonly string[]).includes(value);
}
