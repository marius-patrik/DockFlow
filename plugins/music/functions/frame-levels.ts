/** RMS + peak of a time-domain frame (bytes centred on 128, or floats -1..1). */
export function frameLevels(
  frame: ArrayLike<number>,
  byteFrame = true,
): { rms: number; peak: number } {
  if (!frame.length) return { rms: 0, peak: 0 };
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < frame.length; i++) {
    const value = byteFrame ? ((frame[i] ?? 128) - 128) / 128 : (frame[i] ?? 0);
    sum += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  return { rms: Math.min(1, Math.sqrt(sum / frame.length)), peak: Math.min(1, peak) };
}
