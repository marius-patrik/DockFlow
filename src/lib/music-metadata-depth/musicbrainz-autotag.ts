import { foldLibraryText } from '../music-library';

export interface AutoTagWanted {
  title: string;
  artist: string;
  album?: string | undefined;
  isrc?: string | null | undefined;
  year?: number | null | undefined;
}

export interface AutoTagCandidate {
  recordingId: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  releaseId: string;
  year: number | null;
  barcode: string;
  label: string;
  catalogueNumber: string;
  isrcs: string[];
  score: number;
  coverArtUrl: string | null;
}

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

function similarity(a: string, b: string): number {
  const left = new Set(foldLibraryText(a).split(/\s+/).filter(Boolean));
  const right = new Set(foldLibraryText(b).split(/\s+/).filter(Boolean));
  if (!left.size || !right.size) return 0;
  if (foldLibraryText(a) === foldLibraryText(b)) return 1;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

/** Deterministic 0–100 score; an ISRC match dominates everything. */
export function scoreAutoTagCandidate(
  candidate: Omit<AutoTagCandidate, 'score' | 'coverArtUrl'>,
  wanted: AutoTagWanted,
): number {
  if (
    wanted.isrc &&
    candidate.isrcs.some((isrc) => isrc.toUpperCase() === wanted.isrc?.toUpperCase())
  ) {
    return 100;
  }
  const score =
    similarity(candidate.title, wanted.title) * 45 +
    similarity(candidate.artist, wanted.artist) * 35 +
    (wanted.album ? similarity(candidate.album, wanted.album) * 15 : 7) +
    (wanted.year && candidate.year === wanted.year ? 5 : 0);
  return Math.round(Math.max(0, Math.min(99, score)));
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
