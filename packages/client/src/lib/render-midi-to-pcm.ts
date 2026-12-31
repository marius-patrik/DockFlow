import type {
  MidiFile,
  MidiIssue,
  MidiPcmOptions,
  MidiPcmRender,
} from '@dockflow/plugin-music/functions/music-midi';
import { midiRenderSchedule } from './midi-render-schedule';
import { renderVoice } from './music-midi-render-voice';

/**
 * Render a MIDI file to interleaved stereo PCM with the built-in
 * synth: GM-family harmonic voices with attack/decay/release
 * envelopes, GM drums on channel 10, velocity/channel gain and
 * equal-power pan, soft-clipped so chords never exceed ±1.
 * Deterministic — the same file renders byte-identical audio.
 */
export function renderMidiToPcm(file: MidiFile, options: MidiPcmOptions = {}): MidiPcmRender {
  const sampleRate = options.sampleRate ?? 44_100;
  const empty = (issues: MidiIssue[]): MidiPcmRender => ({
    sampleRate,
    channels: 2,
    samples: new Float32Array(0),
    durationSeconds: 0,
    peak: 0,
    issues,
  });
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192_000) {
    return empty([
      {
        code: 'invalid-sample-rate',
        message: `Sample rate ${sampleRate} is not an integer in 8000..192000.`,
      },
    ]);
  }
  const releaseSeconds = Math.max(0, Math.min(2, options.releaseSeconds ?? 0.25));
  const masterGain = Math.max(0, Math.min(2, options.masterGain ?? 0.9));
  const maxDurationSeconds = options.maxDurationSeconds ?? 1800;
  const schedule = midiRenderSchedule(file, sampleRate);
  const durationSeconds = schedule.totalSamples / sampleRate + releaseSeconds;
  if (durationSeconds > maxDurationSeconds) {
    return empty([
      ...schedule.issues,
      {
        code: 'render-too-long',
        message: `Render of ${durationSeconds.toFixed(1)}s exceeds the ${maxDurationSeconds}s limit.`,
      },
    ]);
  }
  const samples = new Float32Array(Math.ceil(durationSeconds * sampleRate) * 2);
  for (const voice of schedule.voices) {
    renderVoice(samples, voice, sampleRate, masterGain, releaseSeconds);
  }
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const clipped = Math.tanh(samples[i] ?? 0);
    samples[i] = clipped;
    peak = Math.max(peak, Math.abs(clipped));
  }
  return { sampleRate, channels: 2, samples, durationSeconds, peak, issues: schedule.issues };
}
