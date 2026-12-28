# Video slice 35 — §32 And More depth

Contract: pure engine `src/lib/video-and-more.ts`, server procedures
`video.more*` (auto-MCP), sidebar section. No new dependencies, no
profile special cases (profile defaults are data evaluated by one engine).

- Multi-view: 2–4 stream grid layout (columns/rows/cell aspect), one
  audio-focus cell, others muted; overflow refused with reason.
- Theatre mode plan: dim shell chrome, centred video width, queue rail
  side/width from viewport; narrow viewport drops rail honestly.
- Per-profile defaults: ratings cap, sout/convert allowed, max volume,
  autoplay — evaluated against a title/action with named refusals.
- Release calendar: tracked shows + episode dates → upcoming/overdue/
  today buckets, next episode per show, diacritics-folded sort.
- HDR analysis: MaxCLL/MaxFALL/min luminance → HDR10/HLG/Dolby-Vision
  class, tone-map target recommendation, honest unknown handling.
- Smart download plan: device profile (max height/bitrate/codec) →
  transcode-or-copy decision + size estimate.
- Phone-as-remote pairing: short code with expiry, transport command
  whitelist validation (pairing transport itself remains pending).
