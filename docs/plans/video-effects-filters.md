# Video effects & filters (parity §34, slice 31)

Contract: pure engine `src/lib/video-effects.ts`, server
`src/server/video-effects.ts` (auto-MCP `video.effects*`), sidebar
`VideoEffectsSection`. Existing named effects stay where they live
(audio chain `src/lib/video-audio.ts`, display effects
`src/lib/video-display.ts`); this slice completes the named set and
adds the chain layer over it.

- Catalogue as data: every §34 named audio/video effect with kind,
  sidebar section, ffmpeg filter, live capability (client CSS vs
  server reopen) and a relative CPU cost at 1080p30.
- Threshold joins `EffectsState` (luma threshold, 0 = off).
- Channel remapping matrix joins `AudioEffectsState`: 2 outputs ×
  8 inputs, `pan` stage, identity default, junk-repaired.
- Filter chain editor: ordered entries with per-filter bypass,
  move up/down, built-in + user presets (JSON save/load,
  junk-tolerant), persisted client-side.
- CPU cost readout: active chain cost scaled by resolution/fps
  with a realtime/headroom/heavy verdict (relative units, stated).
- Before/after split preview of the live adjustment CSS filter
  (brightness/contrast/saturation/hue) over a test pattern; the
  player surface applies the same CSS filter live while the server
  pipeline reopens with the exact eq/hue chain.
- No new dependencies, no profile special cases.
