import type { NetworkState } from '@dockflow/lib/music/music-settings';

/** Metered = save-data, cellular, or a slow effective connection type. */
export function isMeteredConnection(network: NetworkState | null | undefined): boolean {
  if (!network) return false;
  if (network.saveData) return true;
  if (network.type === 'cellular') return true;
  return network.effectiveType === 'slow-2g' || network.effectiveType === '2g';
}
