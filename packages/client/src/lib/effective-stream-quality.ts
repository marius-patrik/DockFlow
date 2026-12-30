import { isMeteredConnection } from './is-metered-connection';
import type { MusicQuality, MusicSettings, NetworkState } from './music-settings';

export function effectiveStreamQuality(
  settings: MusicSettings,
  network: NetworkState | null | undefined,
): MusicQuality {
  return isMeteredConnection(network) ? settings.meteredStreamQuality : settings.streamQuality;
}
