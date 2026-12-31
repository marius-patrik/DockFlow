# Music library sources & ingestion (slice 39) <!-- req:music-library-sources-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-library-sources-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Library — sources & ingestion (measured
18/26 checked, 8 open at conversion). Foundations it builds on:
library roots with per-root enable/disable in `music.libraryRoots`
([music-settings-depth.md](music-settings-depth.md)),
`music.scanHostFolder` chunked recursive scan with
progress/ETA/cancel ([music-performance.md](music-performance.md)),
`music.importFromHost` recursive folder import,
`music.uploadToLibrary` validated upload, Explorer send-to.

## Engine <!-- req:music-library-sources-0003 -->

Pure engine `packages/client/src/lib/music-library-sources.ts`: <!-- req:music-library-sources-0004 -->

- `LIBRARY_SOURCE_KINDS` + `librarySourceCatalogue()`: local folder, <!-- req:music-library-sources-0005 -->
  files/drag-drop, resumable upload, Subsonic/Navidrome, Jellyfin,
  WebDAV, S3, SMB/NFS mounted path, Explorer, browser downloads.
  Each descriptor states capabilities (recursive, watch, resumable,
  mirror), required config fields and honest status.
- `normalizeLibrarySource(value)`: junk-tolerant source record <!-- req:music-library-sources-0006 -->
  (id/name/kind/enabled/location/recursive/watch/interval/quota);
  unknown kinds and unsafe locations dropped; credentials are never
  kept in the record (only `hasCredential`).
- `classifyIngestFiles(names)`: audio / playlist / artwork / lyrics / <!-- req:music-library-sources-0007 -->
  ignored buckets with reasons; hidden and double-extension
  executable names ignored.
- `planIncrementalScan(previous, current, mode)`: manifest diff — <!-- req:music-library-sources-0008 -->
  added / changed (size, mtime or hash) / removed / unchanged;
  incremental mode works only on added+changed, full mode on all;
  capped work list with counts.
- `coalesceWatchEvents(events, debounceMs, nowMs)`: per-path last <!-- req:music-library-sources-0009 -->
  event wins, add+remove cancels, rename pairs preserved, flush time
  = last event + debounce; ready flag.
- `scanProgress({done,total,startedAtMs,nowMs,errors})`: percent, <!-- req:music-library-sources-0010 -->
  rate, ETA seconds, error count; honest null ETA before progress.
- `planChunkedUpload({sizeBytes,chunkBytes,received})`: chunk grid, <!-- req:music-library-sources-0011 -->
  missing chunks, resume offset, complete flag; received ranges are
  clamped/merged, junk ignored.
- `validateRemoteSource(kind, config)`: Subsonic/Jellyfin/WebDAV URL <!-- req:music-library-sources-0012 -->
  + username validation with endpoint builders (Subsonic ping / <!-- req:music-library-sources-0013 -->
  getAlbumList2, Jellyfin /System/Info, WebDAV collection path), <!-- req:music-library-sources-0014 -->
  S3 bucket/region/prefix, SMB/NFS mounted-path shape. Passwords are
  accepted for validation only and never echoed back.
- `libraryShareAccess({ownerId, viewerId, role})` + <!-- req:music-library-sources-0015 -->
  `visibleLibrarySources(sources, viewerId)`: owner full access;
  shared viewer/player/editor roles; other accounts see nothing
  (per-account isolation).

## Server <!-- req:music-library-sources-0016 -->

`packages/server/src/music-library-sources.ts` (auto-MCP): <!-- req:music-library-sources-0017 -->

- `music.librarySourceCatalogue` — descriptors + caller's track <!-- req:music-library-sources-0018 -->
  counts per source/residency from their own library.
- `music.classifyIngest` — classify file names before import. <!-- req:music-library-sources-0019 -->
- `music.planLibraryScan` — incremental/full diff of two manifests. <!-- req:music-library-sources-0020 -->
- `music.watchPlan` — coalesced watch events. <!-- req:music-library-sources-0021 -->
- `music.uploadPlan` — chunked resumable upload plan. <!-- req:music-library-sources-0022 -->
- `music.validateRemoteSource` — config verdict + endpoints, <!-- req:music-library-sources-0023 -->
  credential redacted.
- `music.libraryShareAccess` — role verdict for a share. <!-- req:music-library-sources-0024 -->

No schema change, no new dependency. <!-- req:music-library-sources-0025 -->

## Panel <!-- req:music-library-sources-0026 -->

Music → **Sources** sidebar section (customisable): source <!-- req:music-library-sources-0027 -->
catalogue with per-source library counts, drag-and-drop /
file-picker classification preview (audio files import through the
existing upload path), incremental scan planner readout,
remote-source config validator, chunked-upload plan readout.
EN/CS/SK strings.

## Honest limits <!-- req:music-library-sources-0028 -->

Live mirror sync against a user's Subsonic/Jellyfin/WebDAV/S3 server <!-- req:music-library-sources-0029 -->
needs their server + credentials and is stated as config-validated,
not faked. The watch, resumable-upload and share surfaces are the
checked decision/plan layer over the existing scan, upload and
access paths.
