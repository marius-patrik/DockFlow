# Music library health (slice 30) <!-- req:music-library-health-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:music-library-health-0002 -->

Contract for the Library — sources & ingestion remainder in <!-- req:music-library-health-0003 -->
`.agents/requirements/music.md`: duplicate detection with a keep-best flow,
missing-file detection with relink suggestions, a corrupt/unreadable
quarantine list, per-source storage quota/usage, and backup/restore
of the library database + playlists. No new dependencies; ffprobe and
the content-addressed object store are already in the stack.

## Pure engine — `plugins/music/functions/music-library-health.ts` <!-- req:music-library-health-0004 -->

Input is a plain `HealthTrack` shape (id, title, artist, album, <!-- req:music-library-health-0005 -->
durationMs, isrc, residency, location, format, sizeBytes, source,
favourite, rating, artworkUrl) so the engine is testable without the
database.

- `duplicateGroups(tracks)`: groups recordings that are the same <!-- req:music-library-health-0006 -->
  track. ISRC (normalised, punctuation stripped) wins when present;
  otherwise diacritics-folded artist + title cluster with durations
  within 2 s of each other (album breaks ties only when durations are
  unknown). Each group carries the match reason (`isrc` | `metadata`)
  and a scored `keepBestId`: server residency beats client beats
  remote, lossless formats beat lossy, higher bytes-per-second wins,
  then metadata completeness, favourite/rating and artwork. Scores
  carry human-readable reasons.
- `classifyTrackHealth(track, file)`: `ok` | `missing` | `corrupt` | <!-- req:music-library-health-0007 -->
  `remote` | `client-unverified` with reasons. A server track whose
  object is absent is missing; zero bytes, a failed ffprobe, or a
  probe with no audio stream is corrupt (quarantine). Client-device
  tracks are unverified from the server and never called missing.
- `relinkSuggestions(track, candidates)`: ranks candidate files <!-- req:music-library-health-0008 -->
  (orphan objects, other tracks' locations) by folded basename
  agreement with title/artist, exact size match and duration match.
- `sourceUsage(tracks, quotaBytes?)`: per-source and per-residency <!-- req:music-library-health-0009 -->
  track counts + bytes, quota fraction and over-quota flag.
- Backup format `dockflow-music-backup` v1: <!-- req:music-library-health-0010 -->
  `buildLibraryBackup(tracks, playlists, exportedAt)` strips absolute
  paths (server objects keep only their content-hash basename, so a
  restore can relink when the object still exists);
  `parseLibraryBackup(value)` junk-validates with bounded strings and
  counts; `restorePlan(backup, existing)` decides create vs skip per
  track (ISRC, else folded artist/title/duration key) and maps
  playlist track references onto existing or to-be-created tracks.

## Server — `packages/server/src/music-library-health.ts` (auto-MCP) <!-- req:music-library-health-0011 -->

- `music.libraryHealth({ quotaBytes?, deepProbe? })` — scans the <!-- req:music-library-health-0012 -->
  caller's tracks, stats server objects, lists orphan objects in the
  store as relink candidates, and returns summary counts, duplicate
  groups, missing tracks with suggestions, the quarantine list and
  source usage. `deepProbe` ffprobes server files (capped) so corrupt
  files surface even when present and non-empty.
- `music.resolveDuplicates({ keepTrackId, removeTrackIds })` — <!-- req:music-library-health-0013 -->
  ownership-checked; favourite/rating merge into the keeper, playlist
  references rewrite to the keeper (deduped), removed rows delete,
  and object bytes delete only when no other track references them.
  MCP confirmation-gated.
- `music.relinkTrack({ trackId, objectName })` — relinks a missing <!-- req:music-library-health-0014 -->
  server track to an object inside the store (basename only, path
  traversal refused), probes it, and updates location/size/format.
- `music.removeQuarantined({ trackIds })` — deletes quarantine rows <!-- req:music-library-health-0015 -->
  (bytes of shared objects survive). MCP confirmation-gated.
- `music.backupLibrary()` — the v1 backup JSON for the caller. <!-- req:music-library-health-0016 -->
- `music.restoreLibrary({ backup })` — merge restore: skips tracks <!-- req:music-library-health-0017 -->
  already present, relinks server objects that still exist, inserts
  the rest as remote, recreates playlists with remapped ids
  (identical name + track set is skipped). MCP confirmation-gated.

## Panel — Music → Library health <!-- req:music-library-health-0018 -->

New customisable sidebar section (`health`): summary counts, source <!-- req:music-library-health-0019 -->
usage bars against a quota the user sets (GB, persisted locally),
duplicate groups with the keep-best pick marked and a one-click
resolve, missing tracks with relink suggestion buttons, quarantine
list with remove, deep-probe rescan, backup download (JSON file) and
restore from a backup file with a result readout. EN/CS/SK strings.

## Verification <!-- req:music-library-health-0020 -->

Unit tests for grouping/scoring/classification/suggestions/usage and <!-- req:music-library-health-0021 -->
the backup round-trip + restore plan; `.dev/scripts/music-library-health-smoke.ts`
exercises the engine plus a real ffprobe corrupt-file classification
and procedure presence in the router (auto-MCP).
