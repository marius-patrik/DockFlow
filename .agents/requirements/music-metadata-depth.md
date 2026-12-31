# Music metadata & artwork depth (slice 29)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning checklist
[music.md](music.md) §Metadata & artwork (measured 29/31 checked,
2 open at conversion). No new dependencies: ffprobe/ffmpeg and sharp
are already in the stack; MusicBrainz and Cover Art Archive are free
and keyless.

## Data model

`music_tracks` carries two jsonb columns:

- `extended_metadata` — the current extended record: split
  `artists`, `barcode`, `catalogueNumber`, `label`, `copyright`,
  `compilation`, classical `work`/`movement`/`conductor`/
  `orchestra`/`soloist`, `artistSort`/`albumSort`/`titleSort`,
  MusicBrainz recording/release/artist ids, embedded `lyrics`
  (+ `lyricsSynced` flag), ReplayGain track/album gain + peak, tag
  `playCount`, artwork provenance (`artworkSource`, server artwork
  object name, artist image object name) and the normalised
  `genrePath`.
- `file_metadata` — the last tag snapshot read from the server file
  (core + extended fields), so the conflict view can show file tags
  beside database overrides without touching either. Database values
  are never overwritten by a refresh unless the caller explicitly
  chooses `fill-missing` or `file-wins`.

Both are junk-repaired by `normalizeExtendedMetadata` on every read
path that matters; unknown keys are dropped, strings bounded,
numbers clamped.

## Engine

Pure engine `packages/client/src/lib/music-metadata-depth/`
(per-function modules behind its `index.ts`):

- `extendedMetadataFromProbeTags(tags)`: one mapping for the names
  ID3v2.3/v2.4, Vorbis comments, MP4 atoms and APE tags surface as
  through ffprobe (including `TXXX`/`----` style MusicBrainz ids,
  `USLT`/`lyrics`, ReplayGain variants, `TCMP`/`cpil` compilation,
  classical and sort-name fields).
- `splitArtists(value, options)`: configurable splitting on
  `feat.`/`ft.`/`featuring`, `&`, commas, `x`, `with`, `vs.` and
  semicolons; each rule can be switched off (band names with `&`
  survive when the ampersand rule is off).
- `normalizeGenre(value)` + `genreTree(tracks)`: alias folding
  (hip-hop/hip hop/rap variants, DnB, EDM, R&B…) into a canonical
  genre with a hierarchy path (`Electronic > Drum & Bass`); the tree
  carries counts and track ids per node.
- `albumGroupingKey(track)` / `isVariousArtists(track)`: compilation
  flag or a Various Artists album artist groups every track of the
  album together regardless of track artist; disc numbers stay in
  the ordering, not the key.
- `deriveSortName(name)`: `The Beatles` → `Beatles, The`, leading
  articles in EN/CS/SK, explicit sort fields always win in grouping.
- `filenameFromMetadata(pattern, track)` and
  `metadataFromFilenamePattern(pattern, filename)`: `%artist%`,
  `%album%`, `%title%`, `%track%` (zero-padded), `%disc%`, `%year%`,
  `%genre%`, `%composer%` tokens both ways, path-unsafe characters
  sanitised, missing values collapse their separators.
- `metadataConflicts(file, database)`: per-field rows where the file
  snapshot and the database disagree, with both values.
- `parseMusicBrainzRecordingSearch(json, wanted)` +
  `scoreAutoTagCandidate(candidate, wanted)`: candidates with
  title/artist/album/year/ISRC/MBIDs and a deterministic score
  (ISRC match dominates, then folded title/artist/album similarity).
- `artworkCandidateNames()`: folder-artwork and artist-image
  filename priority (`cover`, `folder`, `front`, `album`, `artist`,
  …).

## Server

Procedures in `packages/server/src/music/metadata-depth-procedures.ts`
(auto-MCP):

- Import/probe: `probeAudio` also returns extended tags and attached
  picture streams. Import stores both metadata columns, extracts the
  front cover (then booklet images) into the content-addressed
  artwork store, and falls back to folder artwork / artist images
  beside the source file on host import. Artwork is served
  same-origin at `GET /api/music/artwork/:trackId` (session +
  ownership checked); `artworkUrl` points there for server artwork.
- `music.trackMetadataDetail({ trackId })` — core + extended + file
  snapshot + conflicts + split artists + genre path + filename
  preview + embedded picture inventory.
- `music.refreshTrackFileMetadata({ trackId, apply })` — re-reads
  the server file's tags into `file_metadata`; `apply: 'none' |
  'fill-missing' | 'file-wins'` controls whether database fields
  move.
- `music.updateTrackMetadata` also accepts the extended fields,
  splits core/extended server-side, and every metadata mutation
  returns an `undo` payload (previous core + extended values per
  track). `music.undoMetadataEdit({ entries })` restores it — batch
  edits are undoable from the panel and from MCP.
- `music.writeTrackTags({ ids })` — host-gated, confirmation-gated.
  Copy-on-write: ffmpeg remuxes (`-map 0 -c copy`, all streams and
  attached pictures preserved) with the database metadata written as
  format-correct tags into a staging file, which becomes a new
  content-addressed object; the track's location/size move to it and
  the file snapshot refreshes. Shared objects are never mutated.
  Per-track results report plainly when a format cannot carry tags.
- `music.setTrackArtwork({ ids, source, embed })` — host-gated,
  confirmation-gated. Source is an image URL (SSRF-guarded fetch),
  an uploaded image (base64), Cover Art Archive front cover for the
  track's MusicBrainz release, or `remove`. Bytes are validated as
  an image (sharp), stored content-addressed, and optionally
  embedded into the audio file through the same copy-on-write remux.
- `music.autoTagCandidates({ trackId })` — MusicBrainz recording
  search by ISRC when present, else artist + title (+ album), scored
  candidates with cover-art availability.
  `music.applyAutoTag({ trackId, recordingId, fields })` re-fetches
  the recording server-side and applies the chosen fields (never
  trusts client-supplied tag values), returning undo.
- `music.genreTree` + `music.renameGenre({ from, to })` — normalised
  hierarchy over the library; rename/merge rewrites matching tracks
  and returns undo.
- `music.filenamePattern({ pattern, trackId?, filename? })` —
  preview both directions for agents and the panel.

## Panel

- Customisable **Metadata** sidebar section
  (`music-metadata-view.tsx`) for the current track: extended
  fields, embedded lyrics/ReplayGain/identifiers, file-vs-database
  conflict table with refresh + apply choices, artwork (current
  image, replace from file/URL/Cover Art Archive, remove, embed
  toggle), write-tags action, auto-tag candidates with scores and
  per-candidate apply, genre tree with rename/merge,
  filename-pattern preview both ways, split-artist preview with rule
  toggles.
- The batch editor carries the extended fields (identifiers, label,
  classical, sort names, compilation, ReplayGain) and an Undo button
  after a save. Album grouping honours compilation/Various Artists;
  artist grouping uses split artists and sort names.
- EN/CS/SK strings throughout.

## Honest limits

Tag write-back covers the containers ffmpeg can remux with metadata
(MP3/ID3, FLAC/Ogg/Opus Vorbis comments, M4A atoms, WAV/AIFF,
APE-tag carriers where the muxer supports them); anything else
reports plainly per track instead of pretending. WAV RIFF-INFO is a
subset. Acoustic fingerprint identification depends on a
Chromaprint binary + AcoustID key (per-account service key with env
fallback); without them it reports its status rather than faking a
match.
