# Music metadata & artwork depth (slice 29) <!-- req:music-metadata-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-metadata-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Metadata & artwork (measured 29/
 at conversion). No new dependencies: ffprobe/ffmpeg and sharp
are already in the stack; MusicBrainz and Cover Art Archive are free
and keyless.

## Data model <!-- req:music-metadata-depth-0003 -->

`music_tracks` carries two jsonb columns: <!-- req:music-metadata-depth-0004 -->

- `extended_metadata` — the current extended record: split <!-- req:music-metadata-depth-0005 -->
  `artists`, `barcode`, `catalogueNumber`, `label`, `copyright`,
  `compilation`, classical `work`/`movement`/`conductor`/
  `orchestra`/`soloist`, `artistSort`/`albumSort`/`titleSort`,
  MusicBrainz recording/release/artist ids, embedded `lyrics`
  (+ `lyricsSynced` flag), ReplayGain track/album gain + peak, tag
  `playCount`, artwork provenance (`artworkSource`, server artwork
  object name, artist image object name) and the normalised
  `genrePath`.
- `file_metadata` — the last tag snapshot read from the server file <!-- req:music-metadata-depth-0006 -->
  (core + extended fields), so the conflict view can show file tags
  beside database overrides without touching either. Database values
  are never overwritten by a refresh unless the caller explicitly
  chooses `fill-missing` or `file-wins`.

Both are junk-repaired by `normalizeExtendedMetadata` on every read <!-- req:music-metadata-depth-0007 -->
path that matters; unknown keys are dropped, strings bounded,
numbers clamped.

## Engine <!-- req:music-metadata-depth-0008 -->

Pure engine  <!-- req:music-metadata-depth-0009 -->
(per-function modules behind its `index.ts`):

- `extendedMetadataFromProbeTags(tags)`: one mapping for the names <!-- req:music-metadata-depth-0010 -->
  ID3v2.3/v2.4, Vorbis comments, MP4 atoms and APE tags surface as
  through ffprobe (including `TXXX`/`----` style MusicBrainz ids,
  `USLT`/`lyrics`, ReplayGain variants, `TCMP`/`cpil` compilation,
  classical and sort-name fields).
- `splitArtists(value, options)`: configurable splitting on <!-- req:music-metadata-depth-0011 -->
  `feat.`/`ft.`/`featuring`, `&`, commas, `x`, `with`, `vs.` and
  semicolons; each rule can be switched off (band names with `&`
  survive when the ampersand rule is off).
- `normalizeGenre(value)` + `genreTree(tracks)`: alias folding <!-- req:music-metadata-depth-0012 -->
  (hip-hop/hip hop/rap variants, DnB, EDM, R&B…) into a canonical
  genre with a hierarchy path (`Electronic > Drum & Bass`); the tree
  carries counts and track ids per node.
- `albumGroupingKey(track)` / `isVariousArtists(track)`: compilation <!-- req:music-metadata-depth-0013 -->
  flag or a Various Artists album artist groups every track of the
  album together regardless of track artist; disc numbers stay in
  the ordering, not the key.
- `deriveSortName(name)`: `The Beatles` → `Beatles, The`, leading <!-- req:music-metadata-depth-0014 -->
  articles in EN/CS/SK, explicit sort fields always win in grouping.
- `filenameFromMetadata(pattern, track)` and <!-- req:music-metadata-depth-0015 -->
  `metadataFromFilenamePattern(pattern, filename)`: `%artist%`,
  `%album%`, `%title%`, `%track%` (zero-padded), `%disc%`, `%year%`,
  `%genre%`, `%composer%` tokens both ways, path-unsafe characters
  sanitised, missing values collapse their separators.
- `metadataConflicts(file, database)`: per-field rows where the file <!-- req:music-metadata-depth-0016 -->
  snapshot and the database disagree, with both values.
- `parseMusicBrainzRecordingSearch(json, wanted)` + <!-- req:music-metadata-depth-0017 -->
  `scoreAutoTagCandidate(candidate, wanted)`: candidates with
  title/artist/album/year/ISRC/MBIDs and a deterministic score
  (ISRC match dominates, then folded title/artist/album similarity).
- `artworkCandidateNames()`: folder-artwork and artist-image <!-- req:music-metadata-depth-0018 -->
  filename priority (`cover`, `folder`, `front`, `album`, `artist`,
  …).

## Server <!-- req:music-metadata-depth-0019 -->

Procedures in `packages/server/src/music/metadata-depth-procedures.ts` <!-- req:music-metadata-depth-0020 -->
(auto-MCP):

- Import/probe: `probeAudio` also returns extended tags and attached <!-- req:music-metadata-depth-0021 -->
  picture streams. Import stores both metadata columns, extracts the
  front cover (then booklet images) into the content-addressed
  artwork store, and falls back to folder artwork / artist images
  beside the source file on host import. Artwork is served
  same-origin at `GET /api/music/artwork/:trackId` (session +
  ownership checked); `artworkUrl` points there for server artwork.
- `music.trackMetadataDetail({ trackId })` — core + extended + file <!-- req:music-metadata-depth-0022 -->
  snapshot + conflicts + split artists + genre path + filename
  preview + embedded picture inventory.
- `music.refreshTrackFileMetadata({ trackId, apply })` — re-reads <!-- req:music-metadata-depth-0023 -->
  the server file's tags into `file_metadata`; `apply: 'none' |
  'fill-missing' | 'file-wins'` controls whether database fields
  move.
- `music.updateTrackMetadata` also accepts the extended fields, <!-- req:music-metadata-depth-0024 -->
  splits core/extended server-side, and every metadata mutation
  returns an `undo` payload (previous core + extended values per
  track). `music.undoMetadataEdit({ entries })` restores it — batch
  edits are undoable from the panel and from MCP.
- `music.writeTrackTags({ ids })` — host-gated, confirmation-gated. <!-- req:music-metadata-depth-0025 -->
  Copy-on-write: ffmpeg remuxes (`-map 0 -c copy`, all streams and
  attached pictures preserved) with the database metadata written as
  format-correct tags into a staging file, which becomes a new
  content-addressed object; the track's location/size move to it and
  the file snapshot refreshes. Shared objects are never mutated.
  Per-track results report plainly when a format cannot carry tags.
- `music.setTrackArtwork({ ids, source, embed })` — host-gated, <!-- req:music-metadata-depth-0026 -->
  confirmation-gated. Source is an image URL (SSRF-guarded fetch),
  an uploaded image (base64), Cover Art Archive front cover for the
  track's MusicBrainz release, or `remove`. Bytes are validated as
  an image (sharp), stored content-addressed, and optionally
  embedded into the audio file through the same copy-on-write remux.
- `music.autoTagCandidates({ trackId })` — MusicBrainz recording <!-- req:music-metadata-depth-0027 -->
  search by ISRC when present, else artist + title (+ album), scored
  candidates with cover-art availability.
  `music.applyAutoTag({ trackId, recordingId, fields })` re-fetches
  the recording server-side and applies the chosen fields (never
  trusts client-supplied tag values), returning undo.
- `music.genreTree` + `music.renameGenre({ from, to })` — normalised <!-- req:music-metadata-depth-0028 -->
  hierarchy over the library; rename/merge rewrites matching tracks
  and returns undo.
- `music.filenamePattern({ pattern, trackId?, filename? })` — <!-- req:music-metadata-depth-0029 -->
  preview both directions for agents and the panel.

## Panel <!-- req:music-metadata-depth-0030 -->

- Customisable **Metadata** sidebar section <!-- req:music-metadata-depth-0031 -->
  (`music-metadata-view.tsx`) for the current track: extended
  fields, embedded lyrics/ReplayGain/identifiers, file-vs-database
  conflict table with refresh + apply choices, artwork (current
  image, replace from file/URL/Cover Art Archive, remove, embed
  toggle), write-tags action, auto-tag candidates with scores and
  per-candidate apply, genre tree with rename/merge,
  filename-pattern preview both ways, split-artist preview with rule
  toggles.
- The batch editor carries the extended fields (identifiers, label, <!-- req:music-metadata-depth-0032 -->
  classical, sort names, compilation, ReplayGain) and an Undo button
  after a save. Album grouping honours compilation/Various Artists;
  artist grouping uses split artists and sort names.
- EN/CS/SK strings throughout. <!-- req:music-metadata-depth-0033 -->

## Honest limits <!-- req:music-metadata-depth-0034 -->

Tag write-back covers the containers ffmpeg can remux with metadata <!-- req:music-metadata-depth-0035 -->
(MP3/ID3, FLAC/Ogg/Opus Vorbis comments, M4A atoms, WAV/AIFF,
APE-tag carriers where the muxer supports them); anything else
reports plainly per track instead of pretending. WAV RIFF-INFO is a
subset. Acoustic fingerprint identification depends on a
Chromaprint binary + AcoustID key (per-account service key with env
fallback); without them it reports its status rather than faking a
match.

## Preserved contract detail (former plan: music-metadata-depth.md; disposition: preserved) <!-- req:music-metadata-depth-0036 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-metadata-depth-0037 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for the Metadata & artwork parity section <!-- req:music-metadata-depth-0038 -->
(`.agents/requirements/music.md`). Slice 6 delivered the core fields, facets and
single/batch editor; this slice completes the depth around them without
new dependencies: ffprobe/ffmpeg and sharp are already in the stack,
MusicBrainz and Cover Art Archive are free and keyless.

`music_tracks` gains two jsonb columns (db:push on merge): <!-- req:music-metadata-depth-0039 -->

- `extended_metadata` — the current extended record: split `artists`, <!-- req:music-metadata-depth-0040 -->
  `barcode`, `catalogueNumber`, `label`, `copyright`, `compilation`,
  classical `work`/`movement`/`conductor`/`orchestra`/`soloist`,
  `artistSort`/`albumSort`/`titleSort`, MusicBrainz recording/release/
  artist ids, embedded `lyrics` (+ `lyricsSynced` flag), ReplayGain
  track/album gain + peak, tag `playCount`, artwork provenance
  (`artworkSource`, server artwork object name, artist image object
  name) and the normalised `genrePath`.

path that matters; unknown keys are dropped, strings bounded, numbers <!-- req:music-metadata-depth-0041 -->
clamped.

### Pure engine — `plugins/music/functions/music-metadata-depth.ts` <!-- req:music-metadata-depth-0042 -->

  album together regardless of track artist; disc numbers stay in the <!-- req:music-metadata-depth-0043 -->
  ordering, not the key.

- `artworkCandidateNames()`: folder-artwork and artist-image filename <!-- req:music-metadata-depth-0044 -->
  priority (`cover`, `folder`, `front`, `album`, `artist`, …).

### Server — `packages/server/src/music-metadata-depth.ts` (auto-MCP) <!-- req:music-metadata-depth-0045 -->

  front cover (then booklet images) into the content-addressed artwork <!-- req:music-metadata-depth-0046 -->
  store, and falls back to folder artwork / artist images beside the
  source file on host import. Artwork is served same-origin at
  `GET /api/music/artwork/:trackId` (session + ownership checked);
  `artworkUrl` points there for server artwork.

- `music.refreshTrackFileMetadata({ trackId, apply })` — re-reads the <!-- req:music-metadata-depth-0047 -->
  server file's tags into `file_metadata`; `apply: 'none' |
  'fill-missing' | 'file-wins'` controls whether database fields move.
- `music.updateTrackMetadata` (existing) also accepts the extended <!-- req:music-metadata-depth-0048 -->
  fields, splits core/extended server-side, and every metadata
  mutation returns an `undo` payload (previous core + extended values
  per track). `music.undoMetadataEdit({ entries })` restores it —
  batch edits are undoable from the panel and from MCP.

  confirmation-gated. Source is an image URL (SSRF-guarded fetch), an
  uploaded image (base64), Cover Art Archive front cover for the
  track's MusicBrainz release, or `remove`. Bytes are validated as an
  image (sharp), stored content-addressed, and optionally embedded
  into the audio file through the same copy-on-write remux.

- `music.filenamePattern({ pattern, trackId?, filename? })` — preview <!-- req:music-metadata-depth-0049 -->
  both directions for agents and the panel.

- New customisable **Metadata** sidebar section <!-- req:music-metadata-depth-0050 -->
  (`music-metadata-view.tsx`) for the current track: extended fields,
  embedded lyrics/ReplayGain/identifiers, file-vs-database conflict
  table with refresh + apply choices, artwork (current image, replace
  from file/URL/Cover Art Archive, remove, embed toggle), write-tags
  action, auto-tag candidates with scores and per-candidate apply,
  genre tree with rename/merge, filename-pattern preview both ways,
  split-artist preview with rule toggles.
- The batch editor gains the extended fields (identifiers, label, <!-- req:music-metadata-depth-0051 -->

Acoustic fingerprint identification (Chromaprint/AcoustID) needs a <!-- req:music-metadata-depth-0052 -->
binary + API key decision with the maintainer and stays annotated. Tag
write-back covers the containers ffmpeg can remux with metadata
(MP3/ID3, FLAC/Ogg/Opus Vorbis comments, M4A atoms, WAV/AIFF, APE-tag
carriers where the muxer supports them); anything else reports
plainly per track instead of pretending.
