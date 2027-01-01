# Music playback engine depth (slice 32) <!-- req:music-playback-engine-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-playback-engine-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Playback engine (measured 20/
 at conversion). No new dependencies: WebAudio
(BiquadFilter, StereoPanner, DynamicsCompressor, Gain) is the DSP
platform; pure decision logic lives in
`packages/client/src/lib/music-playback-engine.ts` so panel, server
procedures (auto-MCP) and tests share one implementation. The
base playback controls contract is in [music-app.md](music-app.md).

## Contract <!-- req:music-playback-engine-0003 -->

- Seek bar buffered ranges + time remaining (now-playing surface). <!-- req:music-playback-engine-0004 -->
- ReplayGain / loudness normalisation execution: mode <!-- req:music-playback-engine-0005 -->
  off/track/album, pre-amp, peak-safe gain from ReplayGain tags or
  analysed LUFS (target −14 LUFS), applied on the graph gain node.
- Tone controls (bass/treble shelves), balance, mono mixdown, night <!-- req:music-playback-engine-0006 -->
  mode (dynamic-range compression) in the same graph:
  media → EQ(10) → bass → treble → panner → compressor → gain →
  analyser → destination. Mono uses a channel-count downmix on the
  panner input.
- Per-output volume memory (output device id → volume/muted). <!-- req:music-playback-engine-0007 -->
- Resume position per track (long-form/episodes) + session resume <!-- req:music-playback-engine-0008 -->
  state, persisted locally, pruned and junk-tolerant.
- Sleep timer end-of-album/playlist (context end) alongside minutes <!-- req:music-playback-engine-0009 -->
  and end-of-track.
- Playback error recovery plan: bounded retry with backoff, then <!-- req:music-playback-engine-0010 -->
  skip with a stated reason.
- Intro skip / preview mode decision (play first N seconds). <!-- req:music-playback-engine-0011 -->
- Server: `music.playbackCatalogue`, `music.playbackResolve` <!-- req:music-playback-engine-0012 -->
  (prefs + track loudness/tags → resolved gain/DSP spec), auto-MCP.

`PlaybackPrefs` carries optional fields (old stored prefs parse <!-- req:music-playback-engine-0013 -->
unchanged): `replayGainMode`, `preampDb`, `bassDb`, `trebleDb`,
`balance`, `mono`, `nightMode`, `introSkipSec`, `outputVolumes`.
`resolvePlaybackGain(input)` returns `{ gainDb, gainLinear, source,
clipped }`. `seekBarModel` returns played/buffered fractions and
remaining seconds. The resume map is `{ [trackKey]: { positionSec,
durationSec, updatedAtMs } }`, capped and pruned.

## Honest limits <!-- req:music-playback-engine-0014 -->

The audio element lives in the panel, so this contract does not <!-- req:music-playback-engine-0015 -->
claim shell-level playback surviving panel unmount, dual-deck
gapless/crossfade execution, pitch shift, spatial/HRTF, Atmos, or
bit-perfect/sample-rate switching; those states are reported as
their parity boxes state them, never as done here.

## Preserved contract detail (former plan: music-playback-engine.md; disposition: preserved) <!-- req:music-playback-engine-0016 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-playback-engine-0017 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for executing the Playback engine parity section beyond the <!-- req:music-playback-engine-0018 -->
slice-4 controls. No new dependencies: WebAudio (BiquadFilter,
StereoPanner, DynamicsCompressor, Gain) is the DSP platform; pure
decision logic lives in `plugins/music/functions/music-playback-engine.ts` so panel,
server procedures (auto-MCP) and tests share one implementation.

- ReplayGain / loudness normalisation execution: mode off/track/album, <!-- req:music-playback-engine-0019 -->
  pre-amp, peak-safe gain from ReplayGain tags or analysed LUFS
  (target −14 LUFS), applied on the graph gain node.

Out of scope, stated plainly: gapless/crossfade dual-deck execution, <!-- req:music-playback-engine-0020 -->
pitch shift, spatial/HRTF, Atmos, bit-perfect/sample-rate switching
(Tauri), wake/alarm scheduling. Their boxes stay open.

`PlaybackPrefs` gains optional fields (old stored prefs parse <!-- req:music-playback-engine-0021 -->

remaining seconds. Resume map is `{ [trackKey]: { positionSec, <!-- req:music-playback-engine-0022 -->
