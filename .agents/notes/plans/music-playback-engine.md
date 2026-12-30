# Music playback engine depth (slice 32)

Contract for executing the Playback engine parity section beyond the
slice-4 controls. No new dependencies: WebAudio (BiquadFilter,
StereoPanner, DynamicsCompressor, Gain) is the DSP platform; pure
decision logic lives in `plugins/music/functions/music-playback-engine.ts` so panel,
server procedures (auto-MCP) and tests share one implementation.

## Scope

- Seek bar buffered ranges + time remaining (now-playing surface).
- ReplayGain / loudness normalisation execution: mode off/track/album,
  pre-amp, peak-safe gain from ReplayGain tags or analysed LUFS
  (target −14 LUFS), applied on the graph gain node.
- Tone controls (bass/treble shelves), balance, mono mixdown, night
  mode (dynamic-range compression) in the same graph:
  media → EQ(10) → bass → treble → panner → compressor → gain →
  analyser → destination. Mono uses a channel-count downmix on the
  panner input.
- Per-output volume memory (output device id → volume/muted).
- Resume position per track (long-form/episodes) + session resume
  state, persisted locally, pruned and junk-tolerant.
- Sleep timer end-of-album/playlist (context end) alongside minutes
  and end-of-track.
- Playback error recovery plan: bounded retry with backoff, then
  skip with a stated reason.
- Intro skip / preview mode decision (play first N seconds).
- Server: `music.playbackCatalogue`, `music.playbackResolve`
  (prefs + track loudness/tags → resolved gain/DSP spec), auto-MCP.

Out of scope, stated plainly: gapless/crossfade dual-deck execution,
pitch shift, spatial/HRTF, Atmos, bit-perfect/sample-rate switching
(Tauri), wake/alarm scheduling. Their boxes stay open.

## Contracts

`PlaybackPrefs` gains optional fields (old stored prefs parse
unchanged): `replayGainMode`, `preampDb`, `bassDb`, `trebleDb`,
`balance`, `mono`, `nightMode`, `introSkipSec`, `outputVolumes`.
`resolvePlaybackGain(input)` returns `{ gainDb, gainLinear, source,
clipped }`. `seekBarModel` returns played/buffered fractions and
remaining seconds. Resume map is `{ [trackKey]: { positionSec,
durationSec, updatedAtMs } }`, capped and pruned.
