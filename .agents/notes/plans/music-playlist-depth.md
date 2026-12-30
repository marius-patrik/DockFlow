# Music playlist depth (slice 37)

Contract for closing Playlists boxes in `.agents/notes/requirements/music.md`.
No new dependencies, no profile special cases.

## Model

`music_playlists` gains `details jsonb` (db:push on merge), junk-repaired
by `normalizePlaylistDetails` in `plugins/music/functions/music-playlist-depth.ts`:

- `description`, `coverUrl` (http(s)/data:image only)
- `folder` — nested path (`Rock/Slovak`), segments trimmed/capped
- `pinned`, `visibility` (`private` | `public`)
- `deletedAt` — trash; recoverable 30 days, then purgeable
- `collaborators` — `{userId, name, role: editor|viewer, addedAt}`
- `history` — version snapshots `{at, action, actorId, trackIds, name}`
  capped at 50, newest last; every depth mutation records one
- `activity` — `{at, actorId, action, detail}` capped at 100

Old rows parse to defaults. Existing procedures keep working;
`playlists` excludes trashed rows and sorts pinned first.

## Engine (`plugins/music/functions/music-playlist-depth.ts`, pure)

- `normalizePlaylistDetails`, `normalizeFolderPath`
- `playlistFolderTree(playlists)` — nested folders with counts
- `playlistPage(playlist, tracks)` — custom cover or up-to-4 collage,
  description, stats (count/duration/size/lossless/artists/albums/
  genres/decades), collaborators, visibility, pinned
- `enhanceSuggestions(library, playlistTrackIds, limit)` — scored by
  shared artist/genre/album + rating/favourite, existing excluded,
  each with plain reasons (accept = add, reject = dismiss in panel)
- `playlistRadioQueue(library, seedTrackIds, limit)` — deterministic
  endless-similar order from the playlist seed
- `removePositions` / `movePositions` — multi-select remove/reorder
- `expandAddSelection(library, {trackIds, album, artist})` — add
  tracks/albums/artists as one selection
- `sortWithUndo(tracks, field, direction)` + `applyPlaylistUndo`
- `trashState(details, now)` — trashed, days left, purgeable
- `versionDiff(beforeIds, afterIds)` — added/removed/reordered
- `playlistAccess(details, ownerId, userId)` — owner/editor/viewer/none
- `recordVersion(details, …)` / `recordActivity(details, …)`

## Server (`packages/server/src/music-playlist-depth.ts`, auto-MCP)

Owner procedures: `playlistPage`, `playlistFolders`,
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

## Panel

New **Playlist pages** section in Music sidebar: folder tree with
pinned first, playlist page (collage/custom cover, description edit,
stats, collaborators, visibility, pin, folder), in-playlist filter,
multi-select remove/move, sort with undo, enhance suggestions
accept/reject, playlist radio play, trash with restore/purge,
version history with diff + restore. EN/CS/SK.

## Honest partials

- Sharing link stays the slice-17 share system; visibility flag here
  governs listing, link creation remains in Share & social.
- Collaborator track adds reference the owner's library ids; a
  collaborator's own tracks are matched by title/artist when present
  in the owner's library, otherwise reported unmatched.
- Drag reorder already exists in the playlist view; multi-select
  move is button/keyboard driven here.
