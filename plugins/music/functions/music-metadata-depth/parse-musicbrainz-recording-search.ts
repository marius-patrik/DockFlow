import type { AutoTagCandidate, AutoTagWanted } from './musicbrainz-autotag';
import { scoreAutoTagCandidate } from './score-auto-tag-candidate';

interface MbRecording {
  id?: string;
  title?: string;
  score?: number;
  isrcs?: string[];
  'artist-credit'?: Array<{
    name?: string;
    joinphrase?: string;
    artist?: { id?: string; name?: string };
  }>;
  releases?: Array<{
    id?: string;
    title?: string;
    date?: string;
    barcode?: string;
    'label-info'?: Array<{ 'catalog-number'?: string; label?: { name?: string } }>;
  }>;
}

export function parseMusicBrainzRecordingSearch(
  json: unknown,
  wanted: AutoTagWanted,
): AutoTagCandidate[] {
  const recordings = (json as { recordings?: MbRecording[] } | null)?.recordings ?? [];
  const candidates: AutoTagCandidate[] = [];
  for (const recording of recordings) {
    if (!recording.id || !recording.title) continue;
    const credits = recording['artist-credit'] ?? [];
    const artist = credits
      .map((credit) => `${credit.name ?? credit.artist?.name ?? ''}${credit.joinphrase ?? ''}`)
      .join('')
      .trim();
    const release = recording.releases?.[0];
    const labelInfo = release?.['label-info']?.[0];
    const base = {
      recordingId: recording.id,
      title: recording.title,
      artist,
      artistId: credits[0]?.artist?.id ?? '',
      album: release?.title ?? '',
      releaseId: release?.id ?? '',
      year: release?.date ? Number(release.date.slice(0, 4)) || null : null,
      barcode: release?.barcode ?? '',
      label: labelInfo?.label?.name ?? '',
      catalogueNumber: labelInfo?.['catalog-number'] ?? '',
      isrcs: recording.isrcs ?? [],
    };
    candidates.push({
      ...base,
      score: scoreAutoTagCandidate(base, wanted),
      coverArtUrl: base.releaseId
        ? `https://coverartarchive.org/release/${base.releaseId}/front-500`
        : null,
    });
  }
  return candidates.sort((a, b) => b.score - a.score).slice(0, 10);
}
