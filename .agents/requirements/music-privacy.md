# Music privacy, safety & legal (slice 26)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning checklist
[music.md](music.md) §Privacy, safety & legal (measured 11/11
checked at conversion). No new dependencies. Everything below is
general mechanism, no profile special cases; every procedure
auto-projects as MCP.

## Engine

Pure engine `packages/client/src/lib/music-privacy.ts`:

- `validateMusicUpload({ filename, sizeBytes, header })` — allowlist
  of audio extensions, decoded-size cap, magic-byte sniff per format
  family (ID3/frame-sync MP3, fLaC, OggS, RIFF/WAVE, ftyp M4A/MP4,
  FORM AIFF, ADIF AAC, EBML WebM/Matroska, WMA GUID, DSF/DFF, APE,
  TTA, WVPK, MIDI), executable/script/archive extensions refused
  outright, double-extension (`song.mp3.exe`, `song.exe.mp3`)
  refused, extension/header mismatch refused. Returns `{ ok, format
  }` or `{ ok: false, reason }`. Uploads are only ever
  probed/decoded by ffprobe/ffmpeg, never executed.
- `validateClientRelPath(path)` — client-device manifest paths must
  be relative: absolute POSIX/Windows-drive/UNC, `..` segments and
  NUL refused, backslashes normalised. Server stores only the
  relative manifest entry; folder handles never leave the device.
- `explicitLabel({ title, album, providerExplicitness })` — provider
  metadata wins (`explicit`/`cleaned` from iTunes), title/album
  markers are the fallback; returns `'explicit' | 'clean' | null`.
- `REMOTE_SOURCE_LICENCES` catalogue — every remote source the app
  talks to (MusicBrainz, Deezer, iTunes, LRCLIB, radio directory,
  podcast feeds, CC/free catalogues) with licence/attribution text
  and what is shown to the user.
- `TokenBucket` rate limiter (pure, clock-injected) + per-provider
  budgets `MUSIC_RATE_LIMITS`; `retryAfterMs` on exhaustion.
- `buildMusicDataExport(rows)` — versioned JSON export shape: tracks
  (incl. favourites), playlists, queue, history, stations,
  podcasts/episodes/bookmarks, acquisitions, social profile/shares.
  Server file locations and other accounts' data are never included.
- `MUSIC_DELETION_TABLES` — ordered table list for delete-my-data;
  account deletion itself cascades via `onDelete: 'cascade'` FKs on
  every music table (verified in schema).

## Server

`packages/server/src/music-privacy.ts`:

- `music.privacyCatalogue` — protections in force, licence/
  attribution catalogue, rate-limit budgets + live bucket state,
  upload rules, private-session/history controls summary.
- `music.exportMyData` — full per-account JSON export (above shape,
  locations stripped).
- `music.deleteMyMusicData({ confirm: 'DELETE' })` — deletes every
  music row for the account in FK-safe order and unlinks server
  audio objects no other account references; confirmation-gated in
  MCP `classify-tool.ts`.
- `music.validateUpload` — dry-run of the upload gate for agents/UI.

## Wiring

- `uploadToLibrary` runs `validateMusicUpload` on decoded bytes
  before staging (extension allowlist + 200 MB cap + magic-byte
  agreement); refusal is a plain `BAD_REQUEST` with the reason.
- `registerClientTrack` runs `validateClientRelPath`.
- Catalogue `fetchJson` goes through the per-provider token bucket +
  bounded TTL cache; 429/`Retry-After` honoured by backing the
  bucket off; exhausted budget serves cache or plain null.
- iTunes `trackExplicitness` flows into catalogue results as
  `explicitness`; panel badges explicit/clean from metadata.
- Panel: **Privacy** sidebar section (customisable like the rest) —
  protections, licences/attribution, rate limits, export download,
  delete-my-data with typed confirmation, private-mode state.
  EN/CS/SK strings.

## Honest limits

- No DRM circumvention anywhere; acquisition stays user-initiated
  per item behind the rights attestation
  ([music-acquisition.md](music-acquisition.md)), no bundled piracy
  index/search — stated in the Privacy view.
- CC licence display covers sources that declare one; a track with
  no declared licence shows its source attribution only.
