# Music performance & scale (slice 25) <!-- req:music-performance-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:music-performance-0002 -->

## Goal <!-- req:music-performance-0003 -->

A 100k-track library stays browsable and searchable without loading <!-- req:music-performance-0004 -->
or rendering the whole catalogue, artwork is served at the size the
surface needs from a bounded cache, large folder scans report
progress and resume, and playback-start/preload decisions follow an
explicit budget. No new dependencies (sharp and TanStack Virtual are
already in the stack; the list window is computed by the pure engine
so it is unit-testable headlessly).

## Contract <!-- req:music-performance-0005 -->

Pure engine `packages/client/src/lib/music-performance.ts` (no DOM, no I/O): <!-- req:music-performance-0006 -->

- `virtualWindow({scrollTop, viewportHeight, rowHeight, count, <!-- req:music-performance-0007 -->
  overscan})` → `{start, end, offsetTop, totalHeight}`; junk inputs
  clamp to a valid window, `end` never exceeds `count`.
- `buildMusicSearchIndex(tracks)` / `searchMusicIndex(index, query, <!-- req:music-performance-0008 -->
  limit)`: diacritics-folded token index over title/artist/album/
  genre; every query term must prefix-match a token; title matches
  rank above artist above album/genre; deterministic tie-break.
- `BoundedCache<K, V>`: LRU with entry and byte budgets; `get` <!-- req:music-performance-0009 -->
  refreshes recency; oversize values are refused, never stored;
  `stats()` reports entries/bytes/evictions.
- `ARTWORK_THUMBNAIL_SIZES = [64, 128, 256, 512]`, <!-- req:music-performance-0010 -->
  `pickArtworkThumbnailSize(cssPx, devicePixelRatio)` → smallest
  size covering the rendered pixels, capped at 512.
- `planScan(files, completed, chunkSize)` → remaining batches in <!-- req:music-performance-0011 -->
  stable order with completed files skipped (resume);
  `scanProgress(done, total, startedAtMs, nowMs)` → percent + ETA;
  `parseScanCheckpoint` junk-tolerant.
- `preloadDecision({remainingSec, bufferedSec, saveData, <!-- req:music-performance-0012 -->
  effectiveType})` → preload the next track only inside the window
  and never on save-data/slow links.
- `playbackStartStats(samplesMs)` → count/p50/p95/within-300ms. <!-- req:music-performance-0013 -->

Server `packages/server/src/music-performance.ts` (all auto-MCP): <!-- req:music-performance-0014 -->

- `music.performanceCatalogue` — budgets and limits as data. <!-- req:music-performance-0015 -->
- `music.libraryPage {query?, cursor?, limit≤200, sort?, <!-- req:music-performance-0016 -->
  favouritesOnly?}` — server-side search (ILIKE across
  title/artist/album/genre/composer), total count, keyset
  `nextCursor` (database.md §22: the cursor carries the sort and
  the `(sort key, id)` tuple of the last row, resumes strictly
  after it under the same sort, malformed or cross-sort cursors
  fail closed; gate `music-library-keyset.test.ts`), `elapsedMs`,
  `cached`. The Performance view pages with it (Load more). Results pass through a bounded in-memory
  LRU (128 entries, ~8 MB, 5 s TTL) so repeat searches are served
  from cache; the TTL bounds staleness after library mutations.
- `music.artworkThumbnail {trackId, size}` — owned track only; <!-- req:music-performance-0017 -->
  remote artwork fetched through the SSRF-guarded `fetchUpstream`
  (8 MB cap), resized with sharp to WebP at the requested size,
  disk-cached under `data/music/artwork-cache/` keyed by URL hash +
  size, pruned LRU-by-mtime to 256 MB; returns a data URL plus
  `cached`/`bytes`. Tracks without remote artwork return
  `dataUrl: null` plainly.
- `music.artworkCacheStats`, `music.clearArtworkCache` <!-- req:music-performance-0018 -->
  (host-gated: the cache is shared across accounts by URL hash).
- `music.scanHostFolder {path, offset?, limit≤250}` (host-gated) — <!-- req:music-performance-0019 -->
  chunked, resumable import of a workspace folder: each call imports
  one chunk (copy → probe → content-addressed store, same pipeline
  as `importFromHost`), returns `{total, imported, errors,
  nextOffset, done, percent}`; the client drives chunks, so cancel
  is stopping and resume is continuing from `nextOffset`. Local
  workspace folders; SSH folders keep the existing `importFromHost`.

Schema: indexes on `music_tracks (user_id, created_at)`, <!-- req:music-performance-0020 -->
`(user_id, title)`, `(user_id, artist)` for paged browsing/search
(`db:push` after merge).

Panel: <!-- req:music-performance-0021 -->

- Track lists virtualise above 60 rows: own scroll container, <!-- req:music-performance-0022 -->
  fixed row height, spacer geometry from `virtualWindow`, keyboard
  navigation scrolls the focused row into the window (slice 24
  roving tabindex preserved).
- New Performance sidebar section: catalogue budgets, live <!-- req:music-performance-0023 -->
  server-search timing (query → `libraryPage`, elapsed/cached/total),
  artwork cache stats + clear, folder scan driver with progress,
  ETA, cancel and resume-from-checkpoint (localStorage).
- Heavy views stay out of the initial panel chunk path: the <!-- req:music-performance-0024 -->
  Performance view is `lazy()` like the sidebar Music section;
  visualizer code already loads with Now Playing only.
- EN/CS/SK strings; i18n parity enforced. <!-- req:music-performance-0025 -->

## Honest limits <!-- req:music-performance-0026 -->

- Playback-start <300 ms and no-glitch panel switching are budget + <!-- req:music-performance-0027 -->
  preload policy + measurement helpers; the audio element lives in
  the panel, so switching panels unmounts it — shell-level playback
  engine remains the follow-up (annotated in parity).
- Search cache TTL (5 s) trades a bounded staleness window for <!-- req:music-performance-0028 -->
  perceived speed; mutations are visible after it expires.
- Scan resume is offset-based over a stable sorted file list; files <!-- req:music-performance-0029 -->
  added mid-scan shift offsets (re-scan dedupes by content hash in
  the object store, rows may duplicate — same as `importFromHost`).
