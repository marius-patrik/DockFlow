# Music library sources & ingestion (slice 39)

Contract for closing the Library — sources & ingestion section of
`.agents/notes/requirements/music.md`. Existing foundations stay: library roots with
per-root enable/disable in `music.libraryRoots` (slice 27),
`music.scanHostFolder` chunked recursive scan with progress/ETA/cancel
(slice 25), `music.importFromHost` recursive folder import,
`music.uploadToLibrary` validated upload, Explorer send-to (slice 22).

## Engine — `packages/client/src/lib/music-library-sources.ts` (pure)

- `LIBRARY_SOURCE_KINDS` + `librarySourceCatalogue()`: local folder,
  files/drag-drop, resumable upload, Subsonic/Navidrome, Jellyfin,
  WebDAV, S3, SMB/NFS mounted path, Explorer, browser downloads.
  Each descriptor states capabilities (recursive, watch, resumable,
  mirror), required config fields and honest status.
- `normalizeLibrarySource(value)`: junk-tolerant source record
  (id/name/kind/enabled/location/recursive/watch/interval/quota);
  unknown kinds and unsafe locations dropped; credentials never kept
  in the record (only `hasCredential`).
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

## Server — `packages/server/src/music-library-sources.ts` (auto-MCP)

- `music.librarySourceCatalogue` — descriptors + caller's track
  counts per source/residency from their own library.
- `music.classifyIngest` — classify file names before import.
- `music.planLibraryScan` — incremental/full diff of two manifests.
- `music.watchPlan` — coalesced watch events.
- `music.uploadPlan` — chunked resumable upload plan.
- `music.validateRemoteSource` — config verdict + endpoints,
  credential redacted.
- `music.libraryShareAccess` — role verdict for a share.

No schema change, no new dependency. Live mirror sync against a
user's Subsonic/Jellyfin/WebDAV/S3 server needs their server +
credentials and stays stated as config-validated, not faked.

## Panel — Music → Sources

New sidebar section (customisable): source catalogue with per-source
library counts, drag-and-drop / file-picker classification preview
(audio files import through the existing upload path), incremental
scan planner readout, remote-source config validator, chunked-upload
plan readout. EN/CS/SK strings.

## Parity flips (honest)

Flip: add local folder recursive, add single files/drag-and-drop,
multiple roots enable/disable, manual rescan full+incremental, scan
progress counts/ETA/cancel/errors. Annotate partial: watch folders
(coalescing engine; live watcher wiring remains), resumable chunked
upload (plan engine; transport remains), Subsonic/Jellyfin/WebDAV/
S3/SMB import (config validation + endpoints; live mirror remains),
multi-account/shared (access model; share persistence remains),
Explorer/browser-download import already live via send-to/upload.
