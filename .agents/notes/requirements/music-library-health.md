# Music library health (slice 30)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist.

Contract for the Library — sources & ingestion remainder in
`.agents/notes/requirements/music.md`: duplicate detection with a keep-best flow,
missing-file detection with relink suggestions, a corrupt/unreadable
quarantine list, per-source storage quota/usage, and backup/restore
of the library database + playlists. No new dependencies; ffprobe and
the content-addressed object store are already in the stack.

## Pure engine — `plugins/music/functions/music-library-health.ts`

Input is a plain `HealthTrack` shape (id, title, artist, album,
durationMs, isrc, residency, location, format, sizeBytes, source,
favourite, rating, artworkUrl) so the engine is testable without the
database.

- `duplicateGroups(tracks)`: groups recordings that are the same
  track. ISRC (normalised, punctuation stripped) wins when present;
  otherwise diacritics-folded artist + title cluster with durations
  within 2 s of each other (album breaks ties only when durations are
  unknown). Each group carries the match reason (`isrc` | `metadata`)
  and a scored `keepBestId`: server residency beats client beats
  remote, lossless formats beat lossy, higher bytes-per-second wins,
  then metadata completeness, favourite/rating and artwork. Scores
  carry human-readable reasons.
- `classifyTrackHealth(track, file)`: `ok` | `missing` | `corrupt` |
  `remote` | `client-unverified` with reasons. A server track whose
  object is absent is missing; zero bytes, a failed ffprobe, or a
  probe with no audio stream is corrupt (quarantine). Client-device
  tracks are unverified from the server and never called missing.
- `relinkSuggestions(track, candidates)`: ranks candidate files
  (orphan objects, other tracks' locations) by folded basename
  agreement with title/artist, exact size match and duration match.
- `sourceUsage(tracks, quotaBytes?)`: per-source and per-residency
  track counts + bytes, quota fraction and over-quota flag.
- Backup format `dockflow-music-backup` v1:
  `buildLibraryBackup(tracks, playlists, exportedAt)` strips absolute
  paths (server objects keep only their content-hash basename, so a
  restore can relink when the object still exists);
  `parseLibraryBackup(value)` junk-validates with bounded strings and
  counts; `restorePlan(backup, existing)` decides create vs skip per
  track (ISRC, else folded artist/title/duration key) and maps
  playlist track references onto existing or to-be-created tracks.

## Server — `packages/server/src/music-library-health.ts` (auto-MCP)

- `music.libraryHealth({ quotaBytes?, deepProbe? })` — scans the
  caller's tracks, stats server objects, lists orphan objects in the
  store as relink candidates, and returns summary counts, duplicate
  groups, missing tracks with suggestions, the quarantine list and
  source usage. `deepProbe` ffprobes server files (capped) so corrupt
  files surface even when present and non-empty.
- `music.resolveDuplicates({ keepTrackId, removeTrackIds })` —
  ownership-checked; favourite/rating merge into the keeper, playlist
  references rewrite to the keeper (deduped), removed rows delete,
  and object bytes delete only when no other track references them.
  MCP confirmation-gated.
- `music.relinkTrack({ trackId, objectName })` — relinks a missing
  server track to an object inside the store (basename only, path
  traversal refused), probes it, and updates location/size/format.
- `music.removeQuarantined({ trackIds })` — deletes quarantine rows
  (bytes of shared objects survive). MCP confirmation-gated.
- `music.backupLibrary()` — the v1 backup JSON for the caller.
- `music.restoreLibrary({ backup })` — merge restore: skips tracks
  already present, relinks server objects that still exist, inserts
  the rest as remote, recreates playlists with remapped ids
  (identical name + track set is skipped). MCP confirmation-gated.

## Panel — Music → Library health

New customisable sidebar section (`health`): summary counts, source
usage bars against a quota the user sets (GB, persisted locally),
duplicate groups with the keep-best pick marked and a one-click
resolve, missing tracks with relink suggestion buttons, quarantine
list with remove, deep-probe rescan, backup download (JSON file) and
restore from a backup file with a result readout. EN/CS/SK strings.

## Verification

Unit tests for grouping/scoring/classification/suggestions/usage and
the backup round-trip + restore plan; `.dev/scripts/music-library-health-smoke.ts`
exercises the engine plus a real ffprobe corrupt-file classification
and procedure presence in the router (auto-MCP).
