# Music playlist depth (slice 37)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning checklist
[music.md](music.md) §Playlists (measured 20/22 checked, 2 open at
conversion). No new dependencies, no profile special cases.

## Model

`music_playlists` carries `details jsonb`, junk-repaired by
`normalizePlaylistDetails` in
`packages/client/src/lib/music-playlist-depth.ts`:

- `description`, `coverUrl` (http(s)/data:image only)
- `folder` — nested path (`Rock/Slovak`), segments trimmed/capped
- `pinned`, `visibility` (`private` | `public`)
- `deletedAt` — trash; recoverable 30 days, then purgeable
- `collaborators` — `{userId, name, role: editor|viewer, addedAt}`
- `history` — version snapshots `{at, action, actorId, trackIds,
  name}` capped at 50, newest last; every depth mutation records one
- `activity` — `{at, actorId, action, detail}` capped at 100

Old rows parse to defaults. Existing procedures keep working;
`playlists` excludes trashed rows and sorts pinned first.

## Engine

Pure engine `packages/client/src/lib/music-playlist-depth.ts`:

- `normalizePlaylistDetails`, `normalizeFolderPath`
- `playlistFolderTree(playlists)` — nested folders with counts
- `playlistPage(playlist, tracks)` — custom cover or up-to-4
  collage, description, stats (count/duration/size/lossless/
  artists/albums/genres/decades), collaborators, visibility, pinned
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
- `playlistAccess(details, ownerId, userId)` — owner/editor/viewer/
  none
- `recordVersion(details, …)` / `recordActivity(details, …)`

## Server

`packages/server/src/music-playlist-depth.ts` (auto-MCP). Owner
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

## Panel

**Playlist pages** section in the Music sidebar: folder tree with
pinned first, playlist page (collage/custom cover, description
edit, stats, collaborators, visibility, pin, folder), in-playlist
filter, multi-select remove/move, sort with undo, enhance
suggestions accept/reject, playlist radio play, trash with
restore/purge, version history with diff + restore. EN/CS/SK
strings.

## Honest limits

The sharing link is the slice-17 share system; the visibility flag
here governs listing, link creation remains in Share & social.
Collaborator track adds reference the owner's library ids; a
collaborator's own tracks are matched by title/artist when present
in the owner's library, otherwise reported unmatched. Multi-select
move is button/keyboard driven; drag reorder is the playlist view's
existing path.
