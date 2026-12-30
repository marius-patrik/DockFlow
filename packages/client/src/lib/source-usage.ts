import type { HealthTrack, SourceUsage, UsageReport } from './music-library-health';

export function sourceUsage(tracks: HealthTrack[], quotaBytes?: number | null): UsageReport {
  const byKey = new Map<string, SourceUsage>();
  let totalBytes = 0;
  let serverBytes = 0;
  for (const track of tracks) {
    const key = `${track.source}|${track.residency}`;
    const entry = byKey.get(key) ?? {
      source: track.source,
      residency: track.residency,
      tracks: 0,
      bytes: 0,
    };
    entry.tracks += 1;
    entry.bytes += track.sizeBytes ?? 0;
    byKey.set(key, entry);
    totalBytes += track.sizeBytes ?? 0;
    if (track.residency === 'server') serverBytes += track.sizeBytes ?? 0;
  }
  const quota = quotaBytes && quotaBytes > 0 ? quotaBytes : null;
  return {
    bySource: [...byKey.values()].sort((a, b) => b.bytes - a.bytes),
    totalTracks: tracks.length,
    totalBytes,
    serverBytes,
    quotaBytes: quota,
    quotaFraction: quota ? serverBytes / quota : null,
    overQuota: quota != null && serverBytes > quota,
  };
}
