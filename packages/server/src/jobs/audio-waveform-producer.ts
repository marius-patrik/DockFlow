import { waveformPeaks } from '@dockflow/plugin-music/functions/music-visualizer';
import type { DerivativeProducer } from './media-derivative-handler';
import { runFfmpegPipe } from './run-ffmpeg-pipe';

/**
 * Audio waveform derivative (database.md §9): recipe v1 decodes the
 * first audio stream to mono 8 kHz s16 PCM with ffmpeg and reduces
 * it to 240 normalised peaks, stored as a JSON blob
 * (`{version, buckets, sampleRate, durationSeconds, peaks}`) so any
 * client renders the overview without decoding the source. The
 * producer owns recipe semantics — an unknown version throws
 * (dead-letters visibly) instead of producing v1 bytes under a v2
 * label. PCM output is capped, so an over-long source fails with
 * the reason kept on the job.
 */
const SAMPLE_RATE = 8_000;
const BUCKETS = 240;
const MAX_PCM_BYTES = 64 * 1024 * 1024; // ~67 min at 8 kHz mono s16

export const audioWaveformProducer: DerivativeProducer = {
  derivativeKind: 'waveform',
  produce: async ({ sourceBytes, recipeVersion }) => {
    if (recipeVersion !== 1) {
      throw new Error(`waveform recipe v${recipeVersion} is not implemented (only v1)`);
    }
    const pcm = await runFfmpegPipe({
      label: 'waveform derivative',
      args: [
        '-v',
        'error',
        '-i',
        'pipe:0',
        '-map',
        '0:a:0',
        '-ac',
        '1',
        '-ar',
        String(SAMPLE_RATE),
        '-f',
        's16le',
        'pipe:1',
      ],
      sourceBytes,
      maxOutputBytes: MAX_PCM_BYTES,
      timeoutMs: 120_000,
    });
    const even = pcm.subarray(0, pcm.byteLength - (pcm.byteLength % 2));
    const samples = new Int16Array(even.buffer, even.byteOffset, even.byteLength / 2);
    if (samples.length === 0) {
      throw new Error('waveform derivative: source decoded to no audio samples');
    }
    const peaks = waveformPeaks(samples, BUCKETS, true);
    const durationSeconds = Math.round((samples.length / SAMPLE_RATE) * 1000) / 1000;
    const bytes = new TextEncoder().encode(
      JSON.stringify({
        version: 1,
        buckets: BUCKETS,
        sampleRate: SAMPLE_RATE,
        durationSeconds,
        peaks,
      }),
    );
    return {
      bytes,
      contentType: 'application/json',
      metadata: { buckets: BUCKETS, sampleRate: SAMPLE_RATE, durationSeconds },
    };
  },
};
