import { locationsForTrack } from './locations-for-track';
import type { ResidencyTrackLike } from './music-residency';
import { type ClientSourceMode, type DevicePermission, type DeviceSource } from './music-residency-depth';

/** Per-device source registry derived from the library's copies. */
export function deviceRegistryFromTracks(tracks: ResidencyTrackLike[]): DeviceSource[] {
  const byKey = new Map<string, DeviceSource>();
  for (const track of tracks) {
    for (const location of locationsForTrack(track)) {
      if (location.kind !== 'client') continue;
      const sourceName = location.source || location.uri.split('/')[0] || 'folder';
      const key = `${location.deviceId}|${sourceName}`;
      const entry = byKey.get(key) ?? {
        id: key,
        deviceId: location.deviceId,
        deviceName: location.deviceName,
        name: sourceName,
        mode: 'file-system-access' as ClientSourceMode,
        permission: 'unknown' as DevicePermission,
        trackCount: 0,
        missingCount: 0,
        lastSeenAt: null,
      };
      entry.trackCount += 1;
      if (location.availability === 'missing') entry.missingCount += 1;
      if (location.lastSeenAt && (!entry.lastSeenAt || location.lastSeenAt > entry.lastSeenAt))
        entry.lastSeenAt = location.lastSeenAt;
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()].sort(
    (a, b) => a.deviceName.localeCompare(b.deviceName) || a.name.localeCompare(b.name),
  );
}
