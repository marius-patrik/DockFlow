import { fftMagnitudes } from './fft-magnitudes';

/** Pitch-class energy (C=0 .. B=11) accumulated over the whole track. */
export function chromagram(samples: Float32Array, sampleRate: number): number[] {
  const frameSize = 4096;
  const hop = 2048;
  const chroma = new Array<number>(12).fill(0);
  const frame = new Float32Array(frameSize);
  for (let start = 0; start + frameSize <= samples.length; start += hop) {
    frame.set(samples.subarray(start, start + frameSize));
    const magnitudes = fftMagnitudes(frame);
    for (let bin = 1; bin < magnitudes.length; bin++) {
      const freq = (bin * sampleRate) / frameSize;
      if (freq < 55 || freq > 4000) continue;
      const midi = 69 + 12 * Math.log2(freq / 440);
      const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
      chroma[pitchClass] = (chroma[pitchClass] ?? 0) + (magnitudes[bin] ?? 0);
    }
  }
  const total = chroma.reduce((a, b) => a + b, 0);
  return total > 0 ? chroma.map((value) => value / total) : chroma;
}
