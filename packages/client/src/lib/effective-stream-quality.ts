import type {
  MusicQuality,
  MusicSettings,
  NetworkState,
} from '@dockflow/plugin-music/functions/music-settings';
import { isMeteredConnection } from './is-metered-connection';

export function effectiveStreamQuality(
  settings: MusicSettings,
  network: NetworkState | null | undefined,
): MusicQuality {
  return isMeteredConnection(network) ? settings.meteredStreamQuality : settings.streamQuality;
}
