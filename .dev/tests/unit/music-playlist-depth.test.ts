import { describe, expect, test } from 'bun:test';
import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';
import { enhanceSuggestions } from '../../../packages/client/src/lib/enhance-suggestions';
import { expandAddSelection } from '../../../packages/client/src/lib/expand-add-selection';
import { movePositions } from '../../../packages/client/src/lib/move-positions';
import { emptyPlaylistDetails } from '../../../packages/client/src/lib/music-playlist-depth';
import { normalizeFolderPath } from '../../../packages/client/src/lib/normalize-folder-path';
import { normalizePlaylistDetails } from '../../../packages/client/src/lib/normalize-playlist-details';
import { playlistAccess } from '../../../packages/client/src/lib/playlist-access';
import { playlistFolderTree } from '../../../packages/client/src/lib/playlist-folder-tree';
import { playlistPage } from '../../../packages/client/src/lib/playlist-page';
import { playlistRadioQueue } from '../../../packages/client/src/lib/playlist-radio-queue';
import { recordPlaylistChange } from '../../../packages/client/src/lib/record-playlist-change';
import { removePositions } from '../../../packages/client/src/lib/remove-positions';
import { sortPlaylistsForSidebar } from '../../../packages/client/src/lib/sort-playlists-for-sidebar';
import { sortWithUndo } from '../../../packages/client/src/lib/sort-with-undo';
import { trashState } from '../../../packages/client/src/lib/trash-state';
import { versionDiff } from '../../../packages/client/src/lib/version-diff';

let nextId = 1;
function track(patch: Partial<ExportableTrack & { favourite?: boolean }>) {
  return {
    id: nextId++,
    title: 'Song',
    artist: 'Yzomandias',
    album: 'Album',
    durationMs: 180_000,
    artworkUrl: null,
    format: 'flac',
    sizeBytes: 10_000_000,
    genre: 'Hip hop',
    year: 2020,
    rating: 0,
    favourite: false,
    ...patch,
  };
}

describe('playlist details model', () => {
  test('junk repairs to defaults, folder/cover normalised', () => {
    expect(normalizePlaylistDetails(null)).toEqual(emptyPlaylistDetails);
    expect(normalizePlaylistDetails('junk').visibility).toBe('private');
    const details = normalizePlaylistDetails({
      description: 'x'.repeat(3000),
      coverUrl: 'javascript:alert(1)',
      folder: ' Rock / Slovak / ',
      pinned: true,
      visibility: 'public',
      collaborators: [
        { userId: 'u1', name: 'Sam', role: 'viewer' },
        { userId: 'u1', name: 'Dupe' },
        { name: 'No id' },
      ],
      history: [{ at: 'not-a-date', trackIds: [1] }],
    });
    expect(details.description).toHaveLength(2000);
    expect(details.coverUrl).toBeNull();
    expect(details.folder).toBe('Rock/Slovak');
    expect(details.pinned).toBe(true);
    expect(details.collaborators).toHaveLength(1);
    expect(details.collaborators[0]?.role).toBe('viewer');
    expect(details.history).toHaveLength(0);
    expect(normalizeFolderPath('a/b/c/d/e/f/g/h')).toBe('a/b/c/d/e/f');
  });

  test('record change caps history/activity, access resolves', () => {
    let details = normalizePlaylistDetails({
      collaborators: [{ userId: 'ed', role: 'editor' }],
    });
    for (let i = 0; i < 60; i++) {
      details = recordPlaylistChange(details, {
        at: new Date(2026, 0, 1, 0, i).toISOString(),
        action: 'tracks-added',
        actorId: 'owner',
        name: 'P',
        trackIds: [i],
      });
    }
    expect(details.history).toHaveLength(50);
    expect(details.activity).toHaveLength(60);
    expect(playlistAccess(details, 'owner', 'owner')).toBe('owner');
    expect(playlistAccess(details, 'owner', 'ed')).toBe('editor');
    expect(playlistAccess(details, 'owner', 'stranger')).toBe('none');
  });

  test('folder tree nests, pinned sort first', () => {
    const mk = (id: number, name: string, folder: string, pinned = false) => ({
      id,
      name,
      details: { ...emptyPlaylistDetails, folder, pinned },
    });
    const tree = playlistFolderTree([
      mk(1, 'Root list', ''),
      mk(2, 'SK rap', 'Rock/Slovak'),
      mk(3, 'Rock list', 'Rock'),
    ]);
    expect(tree.rootIds).toEqual([1]);
    expect(tree.folders[0]?.path).toBe('Rock');
    expect(tree.folders[0]?.playlistIds).toEqual([3]);
    expect(tree.folders[0]?.children[0]?.playlistIds).toEqual([2]);
    const sorted = sortPlaylistsForSidebar([mk(1, 'A', ''), mk(2, 'Z', '', true)]);
    expect(sorted[0]?.id).toBe(2);
  });
});

describe('playlist page, enhance, radio', () => {
  const library = [
    track({ title: 'Seed', artworkUrl: 'https://x/1.jpg' }),
    track({ title: 'Same artist', artworkUrl: 'https://x/2.jpg', rating: 5 }),
    track({ title: 'Other genre', artist: 'Someone', album: 'Else', genre: 'Jazz' }),
    track({ title: 'Genre mate', artist: 'Other', album: 'Else2', favourite: true }),
  ];

  test('page collage, custom cover wins, stats', () => {
    const page = playlistPage(emptyPlaylistDetails, library.slice(0, 2));
    expect(page.collageUrls).toHaveLength(2);
    expect(page.stats.artistCount).toBe(1);
    expect(page.stats.decades).toEqual([2020]);
    const custom = playlistPage(
      { ...emptyPlaylistDetails, coverUrl: 'https://x/cover.jpg' },
      library,
    );
    expect(custom.collageUrls).toEqual(['https://x/cover.jpg']);
  });

  test('enhance excludes members, explains, radio continues', () => {
    const seedId = library[0]?.id ?? 0;
    const suggestions = enhanceSuggestions(library, [seedId]);
    expect(suggestions[0]?.trackId).toBe(library[1]?.id);
    expect(suggestions[0]?.reasons.join(' ')).toContain('same artist');
    expect(suggestions.some((s) => s.trackId === seedId)).toBe(false);
    const radio = playlistRadioQueue(library, [seedId], 3);
    expect(radio[0]).toBe(seedId);
    expect(radio).toHaveLength(3);
    expect(new Set(radio).size).toBe(3);
  });
});

describe('playlist edits', () => {
  test('multi-select remove/move, add-selection expansion', () => {
    expect(removePositions([1, 2, 3, 4], [1, 3])).toEqual([1, 3]);
    expect(movePositions([1, 2, 3, 4, 5], [3, 4], 0)).toEqual([4, 5, 1, 2, 3]);
    expect(movePositions([1, 2, 3, 4, 5], [0, 1], 4)).toEqual([3, 4, 1, 2, 5]);
    const library = [
      track({ title: 'One' }),
      track({ title: 'Two' }),
      track({ title: 'Three', artist: 'Other', album: 'Else' }),
    ];
    expect(expandAddSelection(library, { artist: 'yzomandias' })).toHaveLength(2);
    expect(expandAddSelection(library, { album: 'Else' })).toEqual([library[2]!.id]);
    expect(expandAddSelection(library, { trackIds: [9999] })).toEqual([]);
  });

  test('sort undo snapshot, trash state, version diff', () => {
    const tracks = [track({ title: 'B' }), track({ title: 'A' })];
    const { trackIds, undo } = sortWithUndo(tracks, 'title');
    expect(trackIds).toEqual([tracks[1]!.id, tracks[0]!.id]);
    expect(undo.trackIds).toEqual([tracks[0]!.id, tracks[1]!.id]);
    const now = new Date('2026-12-27T00:00:00Z');
    expect(trashState(emptyPlaylistDetails, now).trashed).toBe(false);
    const trashed = { ...emptyPlaylistDetails, deletedAt: '2026-12-20T00:00:00Z' };
    expect(trashState(trashed, now)).toEqual({ trashed: true, daysLeft: 23, purgeable: false });
    const old = { ...emptyPlaylistDetails, deletedAt: '2026-11-01T00:00:00Z' };
    expect(trashState(old, now).purgeable).toBe(true);
    expect(versionDiff([1, 2, 3], [3, 2, 4])).toEqual({
      added: [4],
      removed: [1],
      reordered: true,
    });
  });
});
