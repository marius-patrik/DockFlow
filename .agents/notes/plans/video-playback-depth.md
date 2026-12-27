# Video slice 36 — §5/§6 Playback & timeline depth

Contract: pure engine `src/lib/video-playback-depth.ts`, server procedures
`video.playback*` (auto-MCP), sidebar section. No new dependencies, no
profile special cases.

- Stop plan: position kept vs cleared per setting, resume point stated.
- Queue modes: loop one/all/off + deterministic seeded shuffle order and
  next-item decision (history-aware, no immediate repeat).
- Master volume: panel × master gain, mute precedence, dB readout,
  remembered values normalised/clamped.
- OSD: on/off, position, duration, font scale, opacity — normalised
  style + message plan (what shows, for how long, where).
- Renderer status: browser surface / PiP / Tauri native stated honestly
  with hardware-decode probe verdict passthrough.
- Live DVR: seekable window, behind-live distance, live-edge detection,
  jump-to-live target; timeshift pause-live buffer growth plan with cap.
- Timeline bookmarks: normalised/sorted/deduped, timeline marker
  positions (%), nearest-bookmark jump.
- Seek strategy: in-buffer seek vs pipeline restart at target (GOP
  keyframe snap) decision — wiring into transcoded pipeline remains
  annotated partial, box not flipped.
