import { explicitBadge } from './explicit-badge';
import type { EnrichmentTrack } from './music-enrichment';

export function explicitCounts(tracks: EnrichmentTrack[]): { explicit: number; clean: number } {
  let explicit = 0;
  let clean = 0;
  for (const track of tracks) {
    const badge = explicitBadge(track.title, track.album);
    if (badge === 'explicit') explicit++;
    else if (badge === 'clean') clean++;
  }
  return { explicit, clean };
}
