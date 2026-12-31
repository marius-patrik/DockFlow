import {
  type LibraryView,
  type LibraryViewItem,
  MUSIC_VIDEO_PATH,
  MUSIC_VIDEO_TITLE,
} from './video-metadata';

/** Which library view an item belongs to. Music-video detection uses
 * path folders, title markers and genre/artist tags; shows are
 * SxxExx items; movies are year-tagged features. */
export function classifyLibraryView(item: LibraryViewItem): LibraryView {
  const genre = (item.tags.genre ?? '').toLowerCase();
  if (
    MUSIC_VIDEO_PATH.test(item.path) ||
    MUSIC_VIDEO_TITLE.test(item.title) ||
    genre === 'music video' ||
    (item.tags.artist &&
      item.durationSec !== null &&
      item.durationSec <= 900 &&
      item.kind === 'other')
  )
    return 'music-videos';
  if (item.kind === 'show' || (item.season !== null && item.episode !== null)) return 'shows';
  if (item.kind === 'movie' || item.year !== null) return 'movies';
  return 'other';
}
