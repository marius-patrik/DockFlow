import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import { foldLibraryText } from './fold-library-text';
import type { BrowsingTrack, ComposerPage } from './music-browsing-depth';
import { sortLibraryTracks } from './sort-library-tracks';

export function composerPage(tracks: BrowsingTrack[], composer: string): ComposerPage | null {
  const mine = tracks.filter(
    (t) => foldLibraryText(t.composer?.trim() ?? '') === foldLibraryText(composer),
  );
  if (!mine.length) return null;
  const works = new Map<string, BrowsingTrack[]>();
  for (const track of mine) {
    const work = normalizeExtendedMetadata(track.extendedMetadata).work || track.album || '—';
    works.set(work, [...(works.get(work) ?? []), track]);
  }
  return {
    composer: (mine[0] as BrowsingTrack).composer?.trim() || composer,
    trackCount: mine.length,
    works: [...works.entries()]
      .map(([work, workTracks]) => ({ work, tracks: workTracks }))
      .sort((a, b) => foldLibraryText(a.work).localeCompare(foldLibraryText(b.work))),
    recordings: sortLibraryTracks(mine, 'album'),
  };
}
