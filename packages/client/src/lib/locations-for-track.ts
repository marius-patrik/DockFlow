import { clientStateRef } from './client-state-ref';
import type { ResidencyTrackLike, TrackLocation } from './music-residency';
import { isLosslessFormat } from './music-residency-is-lossless-format';
import { kindOf } from './music-residency-kind-of';
import { storedLocations } from './stored-locations';

export function locationsForTrack(track: ResidencyTrackLike): TrackLocation[] {
  const primaryKind = kindOf(track.residency === 'client' ? 'client' : track.residency);
  const clientState = track.residency === 'client' ? clientStateRef(track.externalRefs) : null;
  const locations: TrackLocation[] = [
    {
      id: 'primary',
      kind: track.residency === 'server' || track.residency === 'client' ? primaryKind : 'remote',
      deviceId: clientState?.deviceId ?? '',
      deviceName: clientState?.deviceName ?? '',
      source: clientState?.sourceName || track.source || '',
      uri: track.location ?? track.previewUrl ?? '',
      format: track.format?.toLowerCase() || null,
      sizeBytes: track.sizeBytes ?? null,
      bitrateKbps: null,
      lossless: isLosslessFormat(track.format),
      availability:
        clientState?.state === 'missing'
          ? 'missing'
          : track.location || track.previewUrl
            ? 'available'
            : 'unknown',
      preferred: false,
      hash: '',
      lastSeenAt: clientState?.lastSeenAt ?? null,
      primary: true,
    },
  ];
  if (track.previewUrl && track.previewUrl !== locations[0]?.uri) {
    locations.push({
      id: 'preview',
      kind: 'remote',
      deviceId: '',
      deviceName: '',
      source: 'preview',
      uri: track.previewUrl,
      format: null,
      sizeBytes: null,
      bitrateKbps: null,
      lossless: false,
      availability: 'available',
      preferred: false,
      hash: '',
      lastSeenAt: null,
      primary: false,
    });
  }
  locations.push(...storedLocations(track.externalRefs));
  const seen = new Set<string>();
  const deduped = locations.filter((location) => {
    const key = `${location.kind}|${location.deviceId}|${location.uri}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const preferred = deduped.find((location) => location.preferred && !location.primary);
  for (const location of deduped) location.preferred = location === (preferred ?? deduped[0]);
  return deduped;
}
