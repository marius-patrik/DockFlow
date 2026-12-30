import { channelMatrixFilter } from './channel-matrix-filter';
import { dialogueEnhanceFilter } from './dialogue-enhance-filter';
import { effectiveCompressor } from './effective-compressor';
import { effectiveEqBands } from './effective-eq-bands';
import { normalizeAudioEffects } from './normalize-audio-effects';
import { type AudioEffectsState, type AudioStageId, EQ_BAND_FREQUENCIES } from './video-audio';
import { num } from './video-audio-num';

/**
 * The ordered ffmpeg -af chain for a state, or null when bypassed /
 * default. `replayGainDb` is resolved server-side from the file's
 * tags (null = no tag, stage skipped). Resampling always runs last.
 */
export function audioFilterChain(
  state: AudioEffectsState,
  context: { channels: number | null; replayGainDb: number | null },
): string | null {
  const s = normalizeAudioEffects(state);
  if (s.bypassAll) return null;
  const stages: Record<AudioStageId, string | null> = {
    normalize: s.normalizeEnabled
      ? `loudnorm=I=${num(s.normalizeTargetLufs, 1)}:TP=-1:LRA=11,aresample=48000`
      : null,
    replaygain:
      s.replayGainMode !== 'off' && context.replayGainDb !== null && context.replayGainDb !== 0
        ? `volume=${num(context.replayGainDb, 2)}dB`
        : null,
    eq:
      s.eqEnabled || s.preampDb !== 0
        ? [
            ...(s.preampDb !== 0 ? [`volume=${num(s.preampDb, 1)}dB`] : []),
            ...(s.eqEnabled
              ? effectiveEqBands(s)
                  .map((gain, i) =>
                    gain !== 0
                      ? `equalizer=f=${EQ_BAND_FREQUENCIES[i]}:width_type=o:width=1:g=${num(gain, 1)}`
                      : null,
                  )
                  .filter((f): f is string => f !== null)
              : []),
          ].join(',') || null
        : null,
    compressor: s.compressorEnabled
      ? (() => {
          const c = effectiveCompressor(s);
          return (
            `acompressor=threshold=${num(c.thresholdDb, 1)}dB:ratio=${num(c.ratio, 1)}` +
            `:attack=${num(c.attackMs, 1)}:release=${num(c.releaseMs, 0)}` +
            (c.makeupDb !== 0 ? `,volume=${num(c.makeupDb, 1)}dB` : '')
          );
        })()
      : null,
    dialogue: s.dialogueEnabled ? dialogueEnhanceFilter(context.channels) : null,
    spatial:
      s.spatialMode === 'off'
        ? null
        : s.spatialMode === 'mono'
          ? 'aformat=channel_layouts=mono'
          : s.spatialMode === 'reverse'
            ? 'aformat=channel_layouts=stereo,pan=stereo|c0=c1|c1=c0'
            : s.spatialMode === 'widen'
              ? (() => {
                  const a = (1 + s.stereoWidth) / 2;
                  const b = (1 - s.stereoWidth) / 2;
                  return `aformat=channel_layouts=stereo,pan=stereo|c0=${num(a)}*c0+${num(b)}*c1|c1=${num(b)}*c0+${num(a)}*c1`;
                })()
              : s.spatialMode === 'crossfeed'
                ? `aformat=channel_layouts=stereo,bs2b=profile=${s.crossfeedProfile}`
                : // binaural: Meier crossfeed + a whisper of room echo
                  'aformat=channel_layouts=stereo,bs2b=profile=jmeier,aecho=0.8:0.7:40:0.18',
    matrix: s.channelMatrixEnabled ? channelMatrixFilter(s.channelMatrix) : null,
    karaoke: s.karaokeEnabled
      ? `aformat=channel_layouts=stereo,pan=stereo|c0=c0-${num(s.karaokeStrength, 2)}*c1|c1=c1-${num(s.karaokeStrength, 2)}*c0`
      : null,
    pitch:
      s.pitchSemitones !== 0
        ? `rubberband=pitch=${num(2 ** (s.pitchSemitones / 12), 6)}:formant=preserved`
        : null,
  };
  const chain = s.order.map((stage) => stages[stage]).filter((f): f is string => Boolean(f));
  if (s.resampleRate > 0) {
    chain.push(
      s.resampleQuality === 'high'
        ? `aresample=${s.resampleRate}:precision=28:dither_method=triangular_hp:cutoff=0.97`
        : `aresample=${s.resampleRate}`,
    );
  }
  return chain.length > 0 ? chain.join(',') : null;
}
