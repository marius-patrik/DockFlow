/** Onset envelope: positive energy increase per hop, mean-removed. */
export function onsetEnvelope(samples: Float32Array, sampleRate: number, hopMs = 10): number[] {
  const hop = Math.max(1, Math.round((sampleRate * hopMs) / 1000));
  const frames = Math.floor(samples.length / hop);
  const energy: number[] = [];
  for (let frame = 0; frame < frames; frame++) {
    let sum = 0;
    const start = frame * hop;
    for (let i = start; i < start + hop; i++) sum += (samples[i] ?? 0) ** 2;
    energy.push(Math.sqrt(sum / hop));
  }
  const envelope: number[] = [];
  for (let frame = 0; frame < frames; frame++) {
    envelope.push(Math.max(0, (energy[frame] ?? 0) - (energy[frame - 1] ?? 0)));
  }
  const mean = envelope.reduce((a, b) => a + b, 0) / Math.max(1, envelope.length);
  return envelope.map((value) => value - mean);
}
