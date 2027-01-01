# Music privacy, safety & legal (slice 26) <!-- req:music-privacy-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-privacy-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Privacy, safety & legal (measured 11/11
checked at conversion). No new dependencies. Everything below is
general mechanism, no profile special cases; every procedure
auto-projects as MCP.

## Engine <!-- req:music-privacy-0003 -->

Pure engine `packages/client/src/lib/music-privacy.ts`: <!-- req:music-privacy-0004 -->

- `validateMusicUpload({ filename, sizeBytes, header })` — allowlist <!-- req:music-privacy-0005 -->
  of audio extensions, decoded-size cap, magic-byte sniff per format
  family (ID3/frame-sync MP3, fLaC, OggS, RIFF/WAVE, ftyp M4A/MP4,
  FORM AIFF, ADIF AAC, EBML WebM/Matroska, WMA GUID, DSF/DFF, APE,
  TTA, WVPK, MIDI), executable/script/archive extensions refused
  outright, double-extension (`song.mp3.exe`, `song.exe.mp3`)
  refused, extension/header mismatch refused. Returns `{ ok, format
  }` or `{ ok: false, reason }`. Uploads are only ever
  probed/decoded by ffprobe/ffmpeg, never executed.
- `validateClientRelPath(path)` — client-device manifest paths must <!-- req:music-privacy-0006 -->
  be relative: absolute POSIX/Windows-drive/UNC, `..` segments and
  NUL refused, backslashes normalised. Server stores only the
  relative manifest entry; folder handles never leave the device.
- `explicitLabel({ title, album, providerExplicitness })` — provider <!-- req:music-privacy-0007 -->
  metadata wins (`explicit`/`cleaned` from iTunes), title/album
  markers are the fallback; returns `'explicit' | 'clean' | null`.
- `REMOTE_SOURCE_LICENCES` catalogue — every remote source the app <!-- req:music-privacy-0008 -->
  talks to (MusicBrainz, Deezer, iTunes, LRCLIB, radio directory,
  podcast feeds, CC/free catalogues) with licence/attribution text
  and what is shown to the user.
- `TokenBucket` rate limiter (pure, clock-injected) + per-provider <!-- req:music-privacy-0009 -->
  budgets `MUSIC_RATE_LIMITS`; `retryAfterMs` on exhaustion.
- `buildMusicDataExport(rows)` — versioned JSON export shape: tracks <!-- req:music-privacy-0010 -->
  (incl. favourites), playlists, queue, history, stations,
  podcasts/episodes/bookmarks, acquisitions, social profile/shares.
  Server file locations and other accounts' data are never included.
- `MUSIC_DELETION_TABLES` — ordered table list for delete-my-data; <!-- req:music-privacy-0011 -->
  account deletion itself cascades via `onDelete: 'cascade'` FKs on
  every music table (verified in schema).

## Server <!-- req:music-privacy-0012 -->

`packages/server/src/music-privacy.ts`: <!-- req:music-privacy-0013 -->

- `music.privacyCatalogue` — protections in force, licence/ <!-- req:music-privacy-0014 -->
  attribution catalogue, rate-limit budgets + live bucket state,
  upload rules, private-session/history controls summary.
- `music.exportMyData` — full per-account JSON export (above shape, <!-- req:music-privacy-0015 -->
  locations stripped).
- `music.deleteMyMusicData({ confirm: 'DELETE' })` — deletes every <!-- req:music-privacy-0016 -->
  music row for the account in FK-safe order and unlinks server
  audio objects no other account references; confirmation-gated in
  MCP `classify-tool.ts`.
- `music.validateUpload` — dry-run of the upload gate for agents/UI. <!-- req:music-privacy-0017 -->

## Wiring <!-- req:music-privacy-0018 -->

- `uploadToLibrary` runs `validateMusicUpload` on decoded bytes <!-- req:music-privacy-0019 -->
  before staging (extension allowlist + 200 MB cap + magic-byte
  agreement); refusal is a plain `BAD_REQUEST` with the reason.
- `registerClientTrack` runs `validateClientRelPath`. <!-- req:music-privacy-0020 -->
- Catalogue `fetchJson` goes through the per-provider token bucket + <!-- req:music-privacy-0021 -->
  bounded TTL cache; 429/`Retry-After` honoured by backing the
  bucket off; exhausted budget serves cache or plain null.
- iTunes `trackExplicitness` flows into catalogue results as <!-- req:music-privacy-0022 -->
  `explicitness`; panel badges explicit/clean from metadata.
- Panel: **Privacy** sidebar section (customisable like the rest) — <!-- req:music-privacy-0023 -->
  protections, licences/attribution, rate limits, export download,
  delete-my-data with typed confirmation, private-mode state.
  EN/CS/SK strings.

## Honest limits <!-- req:music-privacy-0024 -->

- No DRM circumvention anywhere; acquisition stays user-initiated <!-- req:music-privacy-0025 -->
  per item behind the rights attestation
  ([music-acquisition.md](music-acquisition.md)), no bundled piracy
  index/search — stated in the Privacy view.
- CC licence display covers sources that declare one; a track with <!-- req:music-privacy-0026 -->
  no declared licence shows its source attribution only.

## Preserved contract detail (former plan: music-privacy.md; disposition: preserved) <!-- req:music-privacy-0027 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-privacy-0028 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for `.agents/requirements/music.md` § Privacy, safety & legal. <!-- req:music-privacy-0029 -->
No new dependencies. Everything below is general mechanism, no
profile special cases; every new procedure auto-projects as MCP.

### Pure engine `plugins/music/functions/music-privacy.ts` <!-- req:music-privacy-0030 -->

  outright, double-extension (`song.mp3.exe`, `song.exe.mp3`) refused, <!-- req:music-privacy-0031 -->
  extension/header mismatch refused. Returns `{ ok, format }` or
  `{ ok: false, reason }`. Uploads are only ever probed/decoded by
  ffprobe/ffmpeg, never executed.

- `buildMusicDataExport(rows)` — versioned JSON export shape: <!-- req:music-privacy-0032 -->
  tracks (incl. favourites), playlists, queue, history, stations,

  Server file locations and other accounts' data never included.

### Server `packages/server/src/music-privacy.ts` <!-- req:music-privacy-0033 -->

- `music.exportMyData` — full per-account JSON export (above shape). <!-- req:music-privacy-0034 -->

  before staging; refusal is a plain `BAD_REQUEST` with the reason.

- Catalogue `fetchJson` goes through per-provider token bucket + <!-- req:music-privacy-0035 -->

- Panel: new **Privacy** sidebar section (customisable like the <!-- req:music-privacy-0036 -->
  rest) — protections, licences/attribution, rate limits, export
  download, delete-my-data with typed confirmation, private-mode
  state. EN/CS/SK strings.

  per item behind the rights attestation (existing), no bundled
  piracy index/search (existing) — stated in the Privacy view.
