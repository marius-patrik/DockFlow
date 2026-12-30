# Music browsing depth (slice 36)

Contract for closing Library browsing boxes in `.agents/notes/requirements/music.md`.
No new dependencies, no profile special cases.

## Engine (`plugins/music/functions/music-browsing-depth.ts`, pure)

Input: `BrowsingTrack` = `LibraryTrackLike` + optional `playCount`,
`explicit`, `downloaded`, `location` (path for folder tree).

- `artistGroups(tracks, mode)` — album-artist vs track-artist toggle:
  album mode groups by albumArtist (fallback artist), track mode splits
  featured artists (`splitArtists`) so guests get their own group.
- `albumPage(tracks, album, artist)` — disc-grouped tracklist in
  disc/track order, total duration, credits (composers, genres, years,
  formats, label/catalogue from extended metadata), more-by-artist albums.
- `artistPage(tracks, artist)` — top tracks (playCount, then rating,
  favourite), albums vs singles/EPs (≤3 tracks or ≤30 min = single/EP),
  appears-on (track artist matches, album artist differs), similar
  artists by shared-genre overlap, totals.
- `genrePage` / `composerPage` — albums, artists/playlists-ready track
  list, works grouped by extended-metadata work for composers, radio
  seed tracks (highest rated/favourite first).
- `folderTree(tracks)` — filesystem tree from `location` paths with
  per-folder track counts/durations, playable folder track lists.
- `applyFilterChips(tracks, chips)` — lossless, favourites, downloaded,
  explicit / non-explicit, decade; chips compose (AND).
- Column chooser model: `BROWSING_COLUMNS` catalogue (title, artist,
  album, year, duration, plays, rating, bitrate, format, BPM, key,
  size, path) + `parseVisibleColumns` junk-repair keeping title first.
- `alphabetJumpIndex(names)` — first index per folded initial letter
  (diacritics folded, `#` for non-letters) for the jump scrubber.
- Grid density: `parseGridDensity` (compact/comfortable/large) +
  artwork px per density.
- Sort gains `playCount` via `sortBrowsingTracks` wrapping library sort.

## Server (`packages/server/src/music-browsing-depth.ts`, auto-MCP)

Account-library backed (musicTracks for session user):
`music.browsingArtists` (mode), `music.albumPage`, `music.artistPage`,
`music.genrePage`, `music.composerPage`, `music.folderTree`,
`music.browsingColumns` (catalogue). Play counts joined from
music_play_history when present.

## Panel

New **Pages** section in Music sidebar: artist mode toggle, filter
chips, column chooser, density select, alphabet scrubber, folder tree,
and album/artist/genre/composer page drill-down from lists. EN/CS/SK.

## Honest partials

- Playlist page (collage/collaborators) stays open — playlists have no
  collaborator model yet.
- Virtualised 100k lists stay open (TanStack Virtual adoption is its
  own slice); alphabet scrubber + chips land here.
- Similar artists are library-local genre overlap, not external data.
