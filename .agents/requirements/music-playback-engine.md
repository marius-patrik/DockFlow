# Music playback engine depth (slice 32)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning checklist
[music.md](music.md) §Playback engine (measured 20/34 checked,
14 open at conversion). No new dependencies: WebAudio
(BiquadFilter, StereoPanner, DynamicsCompressor, Gain) is the DSP
platform; pure decision logic lives in
`packages/client/src/lib/music-playback-engine.ts` so panel, server
procedures (auto-MCP) and tests share one implementation. The
base playback controls contract is in [music-app.md](music-app.md).

## Contract

- Seek bar buffered ranges + time remaining (now-playing surface).
- ReplayGain / loudness normalisation execution: mode
  off/track/album, pre-amp, peak-safe gain from ReplayGain tags or
  analysed LUFS (target −14 LUFS), applied on the graph gain node.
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

`PlaybackPrefs` carries optional fields (old stored prefs parse
unchanged): `replayGainMode`, `preampDb`, `bassDb`, `trebleDb`,
`balance`, `mono`, `nightMode`, `introSkipSec`, `outputVolumes`.
`resolvePlaybackGain(input)` returns `{ gainDb, gainLinear, source,
clipped }`. `seekBarModel` returns played/buffered fractions and
remaining seconds. The resume map is `{ [trackKey]: { positionSec,
durationSec, updatedAtMs } }`, capped and pruned.

## Honest limits

The audio element lives in the panel, so this contract does not
claim shell-level playback surviving panel unmount, dual-deck
gapless/crossfade execution, pitch shift, spatial/HRTF, Atmos, or
bit-perfect/sample-rate switching; those states are reported as
their parity boxes state them, never as done here.
