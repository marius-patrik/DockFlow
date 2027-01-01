# Music browsing depth (slice 36) <!-- req:music-browsing-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-browsing-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Library browsing (measured 25/
 at conversion). No new dependencies, no profile special cases.

## Engine <!-- req:music-browsing-depth-0003 -->

Pure engine `packages/client/src/lib/music-browsing-depth.ts`. Input: <!-- req:music-browsing-depth-0004 -->
`BrowsingTrack` = `LibraryTrackLike` + optional `playCount`,
`explicit`, `downloaded`, `location` (path for the folder tree).

- `artistGroups(tracks, mode)` — album-artist vs track-artist toggle: <!-- req:music-browsing-depth-0005 -->
  album mode groups by albumArtist (fallback artist); track mode
  splits featured artists (`splitArtists`) so guests get their own
  group.
- `albumPage(tracks, album, artist)` — disc-grouped tracklist in <!-- req:music-browsing-depth-0006 -->
  disc/track order, total duration, credits (composers, genres,
  years, formats, label/catalogue from extended metadata),
  more-by-artist albums.
- `artistPage(tracks, artist)` — top tracks (playCount, then rating, <!-- req:music-browsing-depth-0007 -->
  favourite), albums vs singles/EPs (≤3 tracks or ≤30 min =
  single/EP), appears-on (track artist matches, album artist
  differs), similar artists by shared-genre overlap, totals.
- `genrePage` / `composerPage` — albums, artists/playlists-ready <!-- req:music-browsing-depth-0008 -->
  track list, works grouped by extended-metadata work for composers,
  radio seed tracks (highest rated/favourite first).
- `folderTree(tracks)` — filesystem tree from `location` paths with <!-- req:music-browsing-depth-0009 -->
  per-folder track counts/durations and playable folder track lists.
- `applyFilterChips(tracks, chips)` — lossless, favourites, <!-- req:music-browsing-depth-0010 -->
  downloaded, explicit / non-explicit, decade; chips compose (AND).
- Column chooser model: `BROWSING_COLUMNS` catalogue (title, artist, <!-- req:music-browsing-depth-0011 -->
  album, year, duration, plays, rating, bitrate, format, BPM, key,
  size, path) + `parseVisibleColumns` junk-repair keeping title
  first.
- `alphabetJumpIndex(names)` — first index per folded initial letter <!-- req:music-browsing-depth-0012 -->
  (diacritics folded, `#` for non-letters) for the jump scrubber.
- Grid density: `parseGridDensity` (compact/comfortable/large) + <!-- req:music-browsing-depth-0013 -->
  artwork px per density.
- Sort gains `playCount` via `sortBrowsingTracks` wrapping library <!-- req:music-browsing-depth-0014 -->
  sort.

## Server <!-- req:music-browsing-depth-0015 -->

`packages/server/src/music-browsing-depth.ts` (auto-MCP), <!-- req:music-browsing-depth-0016 -->
account-library backed (musicTracks for the session user):
`music.browsingArtists` (mode), `music.albumPage`,
`music.artistPage`, `music.genrePage`, `music.composerPage`,
`music.folderTree`, `music.browsingColumns` (catalogue). Play counts
are joined from music_play_history when present.

## Panel <!-- req:music-browsing-depth-0017 -->

**Pages** section in the Music sidebar: artist mode toggle, filter <!-- req:music-browsing-depth-0018 -->
chips, column chooser, density select, alphabet scrubber, folder
tree, and album/artist/genre/composer page drill-down from lists.
EN/CS/SK strings.

## Honest limits <!-- req:music-browsing-depth-0019 -->

Similar artists are library-local genre overlap, not external data. <!-- req:music-browsing-depth-0020 -->

## Preserved contract detail (former plan: music-browsing-depth.md; disposition: preserved) <!-- req:music-browsing-depth-0021 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-browsing-depth-0022 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for closing Library browsing boxes in `.agents/requirements/music.md`. <!-- req:music-browsing-depth-0023 -->

### Engine (`plugins/music/functions/music-browsing-depth.ts`, pure) <!-- req:music-browsing-depth-0024 -->

Input: `BrowsingTrack` = `LibraryTrackLike` + optional `playCount`, <!-- req:music-browsing-depth-0025 -->
`explicit`, `downloaded`, `location` (path for folder tree).

  album mode groups by albumArtist (fallback artist), track mode splits <!-- req:music-browsing-depth-0026 -->
  featured artists (`splitArtists`) so guests get their own group.

  disc/track order, total duration, credits (composers, genres, years, <!-- req:music-browsing-depth-0027 -->
  formats, label/catalogue from extended metadata), more-by-artist albums.

  favourite), albums vs singles/EPs (≤3 tracks or ≤30 min = single/EP), <!-- req:music-browsing-depth-0028 -->
  appears-on (track artist matches, album artist differs), similar
  artists by shared-genre overlap, totals.
- `genrePage` / `composerPage` — albums, artists/playlists-ready track <!-- req:music-browsing-depth-0029 -->
  list, works grouped by extended-metadata work for composers, radio
  seed tracks (highest rated/favourite first).

  per-folder track counts/durations, playable folder track lists.
- `applyFilterChips(tracks, chips)` — lossless, favourites, downloaded, <!-- req:music-browsing-depth-0030 -->
  explicit / non-explicit, decade; chips compose (AND).

  size, path) + `parseVisibleColumns` junk-repair keeping title first.

- Sort gains `playCount` via `sortBrowsingTracks` wrapping library sort. <!-- req:music-browsing-depth-0031 -->

### Server (`packages/server/src/music-browsing-depth.ts`, auto-MCP) <!-- req:music-browsing-depth-0032 -->

Account-library backed (musicTracks for session user): <!-- req:music-browsing-depth-0033 -->
`music.browsingArtists` (mode), `music.albumPage`, `music.artistPage`,
`music.genrePage`, `music.composerPage`, `music.folderTree`,
`music.browsingColumns` (catalogue). Play counts joined from
music_play_history when present.

New **Pages** section in Music sidebar: artist mode toggle, filter <!-- req:music-browsing-depth-0034 -->
chips, column chooser, density select, alphabet scrubber, folder tree,
and album/artist/genre/composer page drill-down from lists. EN/CS/SK.

- Playlist page (collage/collaborators) stays open — playlists have no <!-- req:music-browsing-depth-0035 -->
  collaborator model yet.
- Virtualised 100k lists stay open (TanStack Virtual adoption is its <!-- req:music-browsing-depth-0036 -->
  own slice); alphabet scrubber + chips land here.
