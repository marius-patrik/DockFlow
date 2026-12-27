# Video session & state (parity §37) — slice 34

Contract: pure engine `src/lib/video-session.ts`, no new dependencies,
no profile special cases. Server procedures `video.session*` (auto-MCP)
evaluate the same engine; the panel Session section persists policy
choices in localStorage and exports/imports state JSON.

- Session snapshot: players (source, position, rate, volume, tracks,
  queue + index), junk-tolerant normalisation, capped counts.
- Per-file/per-stream state keyed by a hash of the credential-free
  source identity; LRU-pruned record store.
- Crash/restart recovery: snapshot age/staleness, playing players
  restore paused, positions clamped to duration when known.
- Independent sessions: same source in two players stays distinct.
- Audio focus policy (pause others / duck others / allow, exceptions)
  and ducking level maths for chat voice / notifications.
- Sleep timer plans: after minutes, at end of item, at end of chapter.
- Wake/alarm status: pending / due / missed for scheduled playback.
- Export/import all video state as versioned JSON; credentials in
  source URLs are stripped on export and import.
