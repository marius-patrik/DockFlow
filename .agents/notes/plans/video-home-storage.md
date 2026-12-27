# Video home row + storage policies (parity §32, slice 29)

Contract: pure engine `src/lib/video-home.ts`, server
`src/server/video-home.ts` (auto-MCP `video.home*`/`video.storagePolicy*`),
sidebar `VideoHomeSection`.

- Continue watching: in-progress items (position >30s, <95% or unknown
  duration, not watched/missing), newest first, progress %, remaining
  seconds, next unwatched episode of same show when current is ≥95%.
  State lives server-side per account, so any device/account surface
  reading the same account sees the same row. Remove = reset position.
- Storage manager: usage by kind + largest files (existing), plus
  prune policies — max cache age days and/or cache budget bytes,
  oldest-first, outputs never deleted, dry-run default, apply explicit.
- No new dependencies, no profile special cases.
