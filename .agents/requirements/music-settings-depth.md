# Music settings depth (slice 27)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning checklist
[music.md](music.md) §Settings & customisation (measured 18/18
checked at conversion). No new dependencies. General mechanism
only, no profile special cases; every procedure auto-projects as
MCP.

## Settings

Per-account `music.*` settings keys:

- `music.libraryRoots` — JSON string, array of `{ path, enabled }`.
  Paths are workspace-relative folders on the server host;
  absolute/drive/UNC/`..`/NUL/`.env*`/internal-dir roots are refused
  by the pure normaliser and again server-side by the shared
  workspace path guard. Cap 16 roots, deduped.
- `music.trackColumns` — JSON string, ordered `[{ id, visible }]`
  over `artist, album, duration, residency, format, genre, year,
  bpm, musicalKey, rating`. Unknown ids dropped, unseen columns
  appended visible; defaults reproduce the stock secondary line
  exactly.

## Engine

Pure engine `packages/client/src/lib/music-settings-depth.ts`:

- `parseLibraryRoots(value)` / `addLibraryRoot` / `removeLibraryRoot`
  / `toggleLibraryRoot` — junk-tolerant, validation reasons plain.
- `validateLibraryRootPath(path)` — `{ ok } | { ok:false, reason }`.
- `parseTrackColumns(value)` / `moveTrackColumn` /
  `toggleTrackColumn` / `trackColumnLine(track, columns, format)` —
  ordered visible fields joined for the row secondary line.
- `autoplayPlan({ enabled, repeat, queueLength, currentIndex, auto })`
  — true only on automatic queue end with repeat off.
- `similarTrackScore(seed, candidate)` + `rankSimilarTracks(seeds,
  candidates, { excludeIds, limit })` — same artist/genre/decade +
  audio-feature closeness, explained, deterministic tie-break.
- `scanDue({ lastScanMs, intervalHours, nowMs, enabledRoots })`.

## Server

`packages/server/src/music-settings-depth.ts` (auto-MCP):

- `music.libraryRootStatus({ path })` — host-gated; shared workspace
  guard; exists/isDirectory/audio file count (bounded walk).
- `music.autoplaySimilar({ seedTrackIds, excludeTrackIds, limit })`
  — owned playable tracks ranked by `rankSimilarTracks`, seeds and
  excluded ids never returned, explicit filter honoured by caller
  setting passed as `hideExplicit`.

## Panel wiring

- Settings view: library-roots editor (add with server validation,
  enable/disable, remove, Scan now driving `music.scanHostFolder`
  chunks with progress), track-column order/visibility editor.
- Scheduled scan: panel effect — when `scanDue`, scan enabled roots
  sequentially once, stamp last-scan (localStorage), toast summary.
- Autoplay: automatic queue end + setting on → fetch
  `music.autoplaySimilar` seeded by the last queue tracks, append
  and play; empty result stops plainly. Repeat modes never autoplay.
- Keybindings: favourite-current, volume up/down, mute, seek ±10 s
  in the rebindable `MUSIC_COMMANDS` catalogue (shell registry,
  palette-visible, Settings → Keybindings edits).

## Honest limits

Roots are workspace folders on the server host (SSH roots keep
`importFromHost`); the scheduled scan runs while the panel is open.
Autoplay draws from the owned library, with no remote catalogue
fetch.
