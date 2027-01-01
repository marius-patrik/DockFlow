# Music playlist depth (slice 37) <!-- req:music-playlist-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-playlist-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Playlists (measured 20/, at
conversion). No new dependencies, no profile special cases.

## Model <!-- req:music-playlist-depth-0003 -->

`music_playlists` carries `details jsonb`, junk-repaired by <!-- req:music-playlist-depth-0004 -->
`normalizePlaylistDetails` in
`packages/client/src/lib/music-playlist-depth.ts`:

- `description`, `coverUrl` (http(s)/data:image only) <!-- req:music-playlist-depth-0005 -->
- `folder` — nested path (`Rock/Slovak`), segments trimmed/capped <!-- req:music-playlist-depth-0006 -->
- `pinned`, `visibility` (`private` | `public`) <!-- req:music-playlist-depth-0007 -->
- `deletedAt` — trash; recoverable 30 days, then purgeable <!-- req:music-playlist-depth-0008 -->
- `collaborators` — `{userId, name, role: editor|viewer, addedAt}` <!-- req:music-playlist-depth-0009 -->
- `history` — version snapshots `{at, action, actorId, trackIds, <!-- req:music-playlist-depth-0010 -->
  name}` capped at 50, newest last; every depth mutation records one
- `activity` — `{at, actorId, action, detail}` capped at 100 <!-- req:music-playlist-depth-0011 -->

Old rows parse to defaults. Existing procedures keep working; <!-- req:music-playlist-depth-0012 -->
`playlists` excludes trashed rows and sorts pinned first.

## Engine <!-- req:music-playlist-depth-0013 -->

Pure engine `packages/client/src/lib/music-playlist-depth.ts`: <!-- req:music-playlist-depth-0014 -->

- `normalizePlaylistDetails`, `normalizeFolderPath` <!-- req:music-playlist-depth-0015 -->
- `playlistFolderTree(playlists)` — nested folders with counts <!-- req:music-playlist-depth-0016 -->
- `playlistPage(playlist, tracks)` — custom cover or up-to-4 <!-- req:music-playlist-depth-0017 -->
  collage, description, stats (count/duration/size/lossless/
  artists/albums/genres/decades), collaborators, visibility, pinned
- `enhanceSuggestions(library, playlistTrackIds, limit)` — scored by <!-- req:music-playlist-depth-0018 -->
  shared artist/genre/album + rating/favourite, existing excluded,
  each with plain reasons (accept = add, reject = dismiss in panel)
- `playlistRadioQueue(library, seedTrackIds, limit)` — deterministic <!-- req:music-playlist-depth-0019 -->
  endless-similar order from the playlist seed
- `removePositions` / `movePositions` — multi-select remove/reorder <!-- req:music-playlist-depth-0020 -->
- `expandAddSelection(library, {trackIds, album, artist})` — add <!-- req:music-playlist-depth-0021 -->
  tracks/albums/artists as one selection
- `sortWithUndo(tracks, field, direction)` + `applyPlaylistUndo` <!-- req:music-playlist-depth-0022 -->
- `trashState(details, now)` — trashed, days left, purgeable <!-- req:music-playlist-depth-0023 -->
- `versionDiff(beforeIds, afterIds)` — added/removed/reordered <!-- req:music-playlist-depth-0024 -->
- `playlistAccess(details, ownerId, userId)` — owner/editor/viewer/ <!-- req:music-playlist-depth-0025 -->
  none
- `recordVersion(details, …)` / `recordActivity(details, …)` <!-- req:music-playlist-depth-0026 -->

## Server <!-- req:music-playlist-depth-0027 -->

`packages/server/src/music-playlist-depth.ts` (auto-MCP). Owner <!-- req:music-playlist-depth-0028 -->
procedures: `music.playlistPage`, `music.playlistFolders`,
`music.updatePlaylistDetails` (description/cover/folder/pinned/
visibility), `music.addToPlaylistSelection` (tracks/album/artist),
`music.removePlaylistPositions`, `music.movePlaylistPositions`,
`music.sortPlaylist` (returns undo snapshot),
`music.undoPlaylistSort`, `music.enhancePlaylist`,
`music.playlistRadio`, `music.trashPlaylist`,
`music.restorePlaylist`, `music.purgePlaylist`,
`music.trashedPlaylists`, `music.playlistHistory`,
`music.restorePlaylistVersion`, `music.setPlaylistCollaborators`.
Collaborator editor access: `music.collaborativePlaylists` lists
playlists shared with the caller; editor collaborators may
add/remove tracks through the same position/selection procedures,
every change in activity + history. Delete is trash (existing
`deletePlaylist` soft-deletes).

## Panel <!-- req:music-playlist-depth-0029 -->

**Playlist pages** section in the Music sidebar: folder tree with <!-- req:music-playlist-depth-0030 -->
pinned first, playlist page (collage/custom cover, description
edit, stats, collaborators, visibility, pin, folder), in-playlist
filter, multi-select remove/move, sort with undo, enhance
suggestions accept/reject, playlist radio play, trash with
restore/purge, version history with diff + restore. EN/CS/SK
strings.

## Honest limits <!-- req:music-playlist-depth-0031 -->

The sharing link is the slice-17 share system; the visibility flag <!-- req:music-playlist-depth-0032 -->
here governs listing, link creation remains in Share & social.
Collaborator track adds reference the owner's library ids; a
collaborator's own tracks are matched by title/artist when present
in the owner's library, otherwise reported unmatched. Multi-select
move is button/keyboard driven; drag reorder is the playlist view's
existing path.

## Preserved contract detail (former plan: music-playlist-depth.md; disposition: preserved) <!-- req:music-playlist-depth-0033 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-playlist-depth-0034 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for closing Playlists boxes in `.agents/requirements/music.md`. <!-- req:music-playlist-depth-0035 -->

`music_playlists` gains `details jsonb` (db:push on merge), junk-repaired <!-- req:music-playlist-depth-0036 -->
by `normalizePlaylistDetails` in `plugins/music/functions/music-playlist-depth.ts`:

- `history` — version snapshots `{at, action, actorId, trackIds, name}` <!-- req:music-playlist-depth-0037 -->
  capped at 50, newest last; every depth mutation records one

### Engine (`plugins/music/functions/music-playlist-depth.ts`, pure) <!-- req:music-playlist-depth-0038 -->

- `playlistPage(playlist, tracks)` — custom cover or up-to-4 collage, <!-- req:music-playlist-depth-0039 -->
  description, stats (count/duration/size/lossless/artists/albums/
  genres/decades), collaborators, visibility, pinned

- `playlistAccess(details, ownerId, userId)` — owner/editor/viewer/none <!-- req:music-playlist-depth-0040 -->

### Server (`packages/server/src/music-playlist-depth.ts`, auto-MCP) <!-- req:music-playlist-depth-0041 -->

Owner procedures: `playlistPage`, `playlistFolders`, <!-- req:music-playlist-depth-0042 -->
`updatePlaylistDetails` (description/cover/folder/pinned/visibility),
`addToPlaylistSelection` (tracks/album/artist), `removePlaylistPositions`,
`movePlaylistPositions`, `sortPlaylist` (returns undo snapshot),
`undoPlaylistSort`, `enhancePlaylist`, `playlistRadio`,
`trashPlaylist`, `restorePlaylist`, `purgePlaylist`, `trashedPlaylists`,
`playlistHistory`, `restorePlaylistVersion`,
`setPlaylistCollaborators`. Collaborator editor access:
`collaborativePlaylists` lists playlists shared with the caller;
editor collaborators may add/remove tracks through the same
position/selection procedures, every change in activity + history.
Delete becomes trash (existing `deletePlaylist` soft-deletes).

New **Playlist pages** section in Music sidebar: folder tree with <!-- req:music-playlist-depth-0043 -->
pinned first, playlist page (collage/custom cover, description edit,
stats, collaborators, visibility, pin, folder), in-playlist filter,
multi-select remove/move, sort with undo, enhance suggestions
accept/reject, playlist radio play, trash with restore/purge,
version history with diff + restore. EN/CS/SK.

- Sharing link stays the slice-17 share system; visibility flag here <!-- req:music-playlist-depth-0044 -->
  governs listing, link creation remains in Share & social.

  in the owner's library, otherwise reported unmatched.
- Drag reorder already exists in the playlist view; multi-select <!-- req:music-playlist-depth-0045 -->
  move is button/keyboard driven here.
