# Music library sources & ingestion (slice 39)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning checklist
[music.md](music.md) §Library — sources & ingestion (measured
18/26 checked, 8 open at conversion). Foundations it builds on:
library roots with per-root enable/disable in `music.libraryRoots`
([music-settings-depth.md](music-settings-depth.md)),
`music.scanHostFolder` chunked recursive scan with
progress/ETA/cancel ([music-performance.md](music-performance.md)),
`music.importFromHost` recursive folder import,
`music.uploadToLibrary` validated upload, Explorer send-to.

## Engine

Pure engine `packages/client/src/lib/music-library-sources.ts`:

- `LIBRARY_SOURCE_KINDS` + `librarySourceCatalogue()`: local folder,
  files/drag-drop, resumable upload, Subsonic/Navidrome, Jellyfin,
  WebDAV, S3, SMB/NFS mounted path, Explorer, browser downloads.
  Each descriptor states capabilities (recursive, watch, resumable,
  mirror), required config fields and honest status.
- `normalizeLibrarySource(value)`: junk-tolerant source record
  (id/name/kind/enabled/location/recursive/watch/interval/quota);
  unknown kinds and unsafe locations dropped; credentials are never
  kept in the record (only `hasCredential`).
- `classifyIngestFiles(names)`: audio / playlist / artwork / lyrics /
  ignored buckets with reasons; hidden and double-extension
  executable names ignored.
- `planIncrementalScan(previous, current, mode)`: manifest diff —
  added / changed (size, mtime or hash) / removed / unchanged;
  incremental mode works only on added+changed, full mode on all;
  capped work list with counts.
- `coalesceWatchEvents(events, debounceMs, nowMs)`: per-path last
  event wins, add+remove cancels, rename pairs preserved, flush time
  = last event + debounce; ready flag.
- `scanProgress({done,total,startedAtMs,nowMs,errors})`: percent,
  rate, ETA seconds, error count; honest null ETA before progress.
- `planChunkedUpload({sizeBytes,chunkBytes,received})`: chunk grid,
  missing chunks, resume offset, complete flag; received ranges are
  clamped/merged, junk ignored.
- `validateRemoteSource(kind, config)`: Subsonic/Jellyfin/WebDAV URL
  + username validation with endpoint builders (Subsonic ping /
  getAlbumList2, Jellyfin /System/Info, WebDAV collection path),
  S3 bucket/region/prefix, SMB/NFS mounted-path shape. Passwords are
  accepted for validation only and never echoed back.
- `libraryShareAccess({ownerId, viewerId, role})` +
  `visibleLibrarySources(sources, viewerId)`: owner full access;
  shared viewer/player/editor roles; other accounts see nothing
  (per-account isolation).

## Server

`packages/server/src/music-library-sources.ts` (auto-MCP):

- `music.librarySourceCatalogue` — descriptors + caller's track
  counts per source/residency from their own library.
- `music.classifyIngest` — classify file names before import.
- `music.planLibraryScan` — incremental/full diff of two manifests.
- `music.watchPlan` — coalesced watch events.
- `music.uploadPlan` — chunked resumable upload plan.
- `music.validateRemoteSource` — config verdict + endpoints,
  credential redacted.
- `music.libraryShareAccess` — role verdict for a share.

No schema change, no new dependency.

## Panel

Music → **Sources** sidebar section (customisable): source
catalogue with per-source library counts, drag-and-drop /
file-picker classification preview (audio files import through the
existing upload path), incremental scan planner readout,
remote-source config validator, chunked-upload plan readout.
EN/CS/SK strings.

## Honest limits

Live mirror sync against a user's Subsonic/Jellyfin/WebDAV/S3 server
needs their server + credentials and is stated as config-validated,
not faked. The watch, resumable-upload and share surfaces are the
checked decision/plan layer over the existing scan, upload and
access paths.
