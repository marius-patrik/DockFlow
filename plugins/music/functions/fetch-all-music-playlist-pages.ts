import type { PlaylistDetails } from './music-playlist-depth';
import { sortPlaylistsForSidebar } from './sort-playlists-for-sidebar';

/**
 * Page through the whole music-playlist list (database.md §22
 * keyset pagination) so every playlist surface sees every
 * playlist, not just the first page, then apply the sidebar order
 * (pinned first, then name) over the complete set — the server
 * pages in `(created_at, id)` order, which is the stable cursor
 * order, not the display order. Fails closed on a repeated cursor,
 * which would otherwise loop forever re-delivering the same
 * playlists; an empty page with a fresh cursor is progress (a run
 * of trashed playlists the server excluded from the page).
 */
export async function fetchAllMusicPlaylistPages<
  Playlist extends { name: string; details: PlaylistDetails },
>(
  fetchPage: (cursor: string | null) => Promise<{ items: Playlist[]; nextCursor: string | null }>,
): Promise<Playlist[]> {
  const playlists: Playlist[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await fetchPage(cursor);
    playlists.push(...page.items);
    if (page.nextCursor === null) return sortPlaylistsForSidebar(playlists);
    if (page.nextCursor === cursor) {
      throw new Error('Music playlist pagination made no progress');
    }
    cursor = page.nextCursor;
  }
}
