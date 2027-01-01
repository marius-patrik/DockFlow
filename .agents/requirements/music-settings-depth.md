# Music settings depth (slice 27) <!-- req:music-settings-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-settings-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Settings & customisation (measured 18/18
checked at conversion). No new dependencies. General mechanism
only, no profile special cases; every procedure auto-projects as
MCP.

## Settings <!-- req:music-settings-depth-0003 -->

Per-account `music.*` settings keys: <!-- req:music-settings-depth-0004 -->

- `music.libraryRoots` — JSON string, array of `{ path, enabled }`. <!-- req:music-settings-depth-0005 -->
  Paths are workspace-relative folders on the server host;
  absolute/drive/UNC/`..`/NUL/`.env*`/internal-dir roots are refused
  by the pure normaliser and again server-side by the shared
  workspace path guard. Cap 16 roots, deduped.
- `music.trackColumns` — JSON string, ordered `[{ id, visible }]` <!-- req:music-settings-depth-0006 -->
  over `artist, album, duration, residency, format, genre, year,
  bpm, musicalKey, rating`. Unknown ids dropped, unseen columns
  appended visible; defaults reproduce the stock secondary line
  exactly.

## Engine <!-- req:music-settings-depth-0007 -->

Pure engine : <!-- req:music-settings-depth-0008 -->

- `parseLibraryRoots(value)` / `addLibraryRoot` / `removeLibraryRoot` <!-- req:music-settings-depth-0009 -->
  / `toggleLibraryRoot` — junk-tolerant, validation reasons plain.
- `validateLibraryRootPath(path)` — `{ ok } | { ok:false, reason }`. <!-- req:music-settings-depth-0010 -->
- `parseTrackColumns(value)` / `moveTrackColumn` / <!-- req:music-settings-depth-0011 -->
  `toggleTrackColumn` / `trackColumnLine(track, columns, format)` —
  ordered visible fields joined for the row secondary line.
- `autoplayPlan({ enabled, repeat, queueLength, currentIndex, auto })` <!-- req:music-settings-depth-0012 -->
  — true only on automatic queue end with repeat off.
- `similarTrackScore(seed, candidate)` + `rankSimilarTracks(seeds, <!-- req:music-settings-depth-0013 -->
  candidates, { excludeIds, limit })` — same artist/genre/decade +
  audio-feature closeness, explained, deterministic tie-break.
- `scanDue({ lastScanMs, intervalHours, nowMs, enabledRoots })`. <!-- req:music-settings-depth-0014 -->

## Server <!-- req:music-settings-depth-0015 -->

`packages/server/src/music-settings-depth.ts` (auto-MCP): <!-- req:music-settings-depth-0016 -->

- `music.libraryRootStatus({ path })` — host-gated; shared workspace <!-- req:music-settings-depth-0017 -->
  guard; exists/isDirectory/audio file count (bounded walk).
- `music.autoplaySimilar({ seedTrackIds, excludeTrackIds, limit })` <!-- req:music-settings-depth-0018 -->
  — owned playable tracks ranked by `rankSimilarTracks`, seeds and
  excluded ids never returned, explicit filter honoured by caller
  setting passed as `hideExplicit`.

## Panel wiring <!-- req:music-settings-depth-0019 -->

- Settings view: library-roots editor (add with server validation, <!-- req:music-settings-depth-0020 -->
  enable/disable, remove, Scan now driving `music.scanHostFolder`
  chunks with progress), track-column order/visibility editor.
- Scheduled scan: panel effect — when `scanDue`, scan enabled roots <!-- req:music-settings-depth-0021 -->
  sequentially once, stamp last-scan (localStorage), toast summary.
- Autoplay: automatic queue end + setting on → fetch <!-- req:music-settings-depth-0022 -->
  `music.autoplaySimilar` seeded by the last queue tracks, append
  and play; empty result stops plainly. Repeat modes never autoplay.
- Keybindings: favourite-current, volume up/down, mute, seek ±10 s <!-- req:music-settings-depth-0023 -->
  in the rebindable `MUSIC_COMMANDS` catalogue (shell registry,
  palette-visible, Settings → Keybindings edits).

## Honest limits <!-- req:music-settings-depth-0024 -->

Roots are workspace folders on the server host (SSH roots keep <!-- req:music-settings-depth-0025 -->
`importFromHost`); the scheduled scan runs while the panel is open.
Autoplay draws from the owned library, with no remote catalogue
fetch.

## Preserved contract detail (former plan: music-settings-depth.md; disposition: preserved) <!-- req:music-settings-depth-0026 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-settings-depth-0027 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for the remaining `.agents/requirements/music.md` § Settings & <!-- req:music-settings-depth-0028 -->
customisation boxes: library roots + scan schedule, column defaults,
autoplay-similar queue-end wiring, Music keybindings. No new
dependencies. General mechanism only, no profile special cases; every
new procedure auto-projects as MCP.

### Settings (settings.json `music.*`, per account) <!-- req:music-settings-depth-0029 -->

- `music.libraryRoots` — JSON string, array of <!-- req:music-settings-depth-0030 -->
  `{ path, enabled }`. Paths are workspace-relative folders on the
  server host; absolute/drive/UNC/`..`/NUL/`.env*`/internal-dir roots
  are refused by the pure normaliser and again server-side by the
  shared workspace path guard. Cap 16 roots, deduped.
- `music.trackColumns` — JSON string, ordered <!-- req:music-settings-depth-0031 -->
  `[{ id, visible }]` over `artist, album, duration, residency,
  format, genre, year, bpm, musicalKey, rating`. Unknown ids dropped,
  unseen columns appended visible; defaults reproduce the stock
  secondary line exactly.

### Pure engine `plugins/music/functions/music-settings-depth.ts` <!-- req:music-settings-depth-0032 -->

### Server `packages/server/src/music-settings-depth.ts` (auto-MCP) <!-- req:music-settings-depth-0033 -->

- `music.autoplaySimilar({ seedTrackIds, excludeTrackIds, limit })` — <!-- req:music-settings-depth-0034 -->
  owned playable tracks ranked by `rankSimilarTracks`, seeds and

  `music.autoplaySimilar` seeded by the last queue tracks, append and
  play; empty result stops plainly. Repeat modes never autoplay.
- Keybindings: add favourite-current, volume up/down, mute, <!-- req:music-settings-depth-0035 -->
  seek ±10 s to the existing rebindable `MUSIC_COMMANDS` catalogue
  (shell registry, palette-visible, Settings → Keybindings edits).

  `importFromHost`); scheduled scan runs while the panel is open.
- Autoplay draws from the owned library (no remote catalogue fetch). <!-- req:music-settings-depth-0036 -->
