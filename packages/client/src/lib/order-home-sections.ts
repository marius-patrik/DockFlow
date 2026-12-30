import type { SectionCustomisation } from '@dockflow/plugin-music/functions/music-settings';

/**
 * music.homeSections -> Discover home section ids, in the user's
 * order and visibility. Home ids without a Discover section
 * (favourites/topArtists/playlists) are skipped; unmapped Discover
 * sections (quickPicks/becauseYouListened) keep their stock place
 * after the mapped ones.
 */
export function orderHomeSections(
  sections: readonly SectionCustomisation[],
): Array<'jumpBackIn' | 'madeForYou' | 'newInLibrary' | 'quickPicks' | 'becauseYouListened'> {
  const mapped: Record<string, 'jumpBackIn' | 'madeForYou' | 'newInLibrary'> = {
    recentlyPlayed: 'jumpBackIn',
    madeForYou: 'madeForYou',
    newReleases: 'newInLibrary',
  };
  const ordered = sections
    .filter((section) => section.visible && mapped[section.id])
    .map((section) => mapped[section.id] as 'jumpBackIn' | 'madeForYou' | 'newInLibrary');
  return [...ordered, 'quickPicks', 'becauseYouListened'];
}
