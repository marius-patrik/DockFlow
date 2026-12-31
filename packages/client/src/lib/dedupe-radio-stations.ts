import type { RadioDirectoryStation } from './music-radio';

/** Dedupe directory results by stream URL, keeping the most-clicked. */
export function dedupeRadioStations(stations: RadioDirectoryStation[]): RadioDirectoryStation[] {
  const byUrl = new Map<string, RadioDirectoryStation>();
  for (const station of stations) {
    const existing = byUrl.get(station.streamUrl);
    if (!existing || station.clickCount > existing.clickCount) {
      byUrl.set(station.streamUrl, station);
    }
  }
  return [...byUrl.values()].sort((a, b) => b.clickCount - a.clickCount);
}
