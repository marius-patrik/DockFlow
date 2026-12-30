import type { MidiRenderVoice } from '@dockflow/plugin-music/functions/music-midi';
import { drumShape } from './music-midi-drum-shape';
import { GM_FAMILIES } from './music-midi-gm-families';
import { noiseSource } from './music-midi-noise-source';

/** Render one scheduled voice into the interleaved stereo buffer. */
export function renderVoice(
  out: Float32Array,
  voice: MidiRenderVoice,
  sampleRate: number,
  masterGain: number,
  releaseSeconds: number,
): void {
  const startFrame = Math.max(0, voice.startSample);
  const totalFrames = out.length / 2;
  // Equal-power pan from the note's CC10 position.
  const panAngle = ((voice.pan + 1) * Math.PI) / 4;
  const gain = voice.gain * voice.channelGain * masterGain * 0.5;
  const leftGain = gain * Math.cos(panAngle) * Math.SQRT2;
  const rightGain = gain * Math.sin(panAngle) * Math.SQRT2;
  const add = (frame: number, value: number) => {
    if (frame < 0 || frame >= totalFrames) return;
    out[frame * 2] = (out[frame * 2] ?? 0) + value * leftGain;
    out[frame * 2 + 1] = (out[frame * 2 + 1] ?? 0) + value * rightGain;
  };
  if (voice.channel === 9) {
    const shape = drumShape(voice.note);
    const frames = Math.min(
      Math.ceil(shape.seconds * sampleRate),
      Math.max(voice.endSample - startFrame, Math.ceil(0.03 * sampleRate)),
      totalFrames - startFrame,
    );
    const noise = noiseSource(voice.note * 131 + startFrame);
    let previousNoise = 0;
    let phase = 0;
    const baseFrequency = shape.kind === 'kick' ? 120 : voice.frequencyHz;
    for (let i = 0; i < frames; i++) {
      const t = i / sampleRate;
      const envelope = Math.exp(-shape.decay * t);
      let value: number;
      if (shape.kind === 'noise') {
        // One-pole high-pass so hats/snare read as noise, not rumble.
        const raw = noise();
        value = (raw - previousNoise * 0.7) * envelope;
        previousNoise = raw;
        if (voice.note === 38 || voice.note === 40) {
          value += 0.6 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-22 * t);
        }
      } else {
        const frequency = baseFrequency * (0.5 + 0.5 * Math.exp(-18 * t)) + 30;
        phase += (2 * Math.PI * frequency) / sampleRate;
        value = Math.sin(phase) * envelope;
      }
      add(startFrame + i, value);
    }
    return;
  }
  const family = GM_FAMILIES[Math.min(15, Math.floor(voice.program / 8))] ?? GM_FAMILIES[0];
  if (!family) return;
  const harmonicSum = family.harmonics.reduce((sum, weight) => sum + weight, 0);
  const noteFrames = Math.max(voice.endSample - startFrame, 1);
  const releaseFrames = Math.ceil(releaseSeconds * sampleRate);
  const frames = Math.min(noteFrames + releaseFrames, totalFrames - startFrame);
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / family.attackSeconds);
    const decay =
      family.sustainLevel + (1 - family.sustainLevel) * Math.exp(-t / family.decaySeconds);
    let envelope = attack * decay;
    if (i >= noteFrames) {
      const releaseT = (i - noteFrames) / sampleRate;
      envelope *= Math.exp(-releaseT / (releaseSeconds / 4));
    }
    let value = 0;
    for (let h = 0; h < family.harmonics.length; h++) {
      value += (family.harmonics[h] ?? 0) * Math.sin(2 * Math.PI * voice.frequencyHz * (h + 1) * t);
    }
    add(startFrame + i, (value / harmonicSum) * envelope);
  }
}
