/** Peak + RMS level in dBFS from AnalyserNode byte time-domain data. */
export function vuLevel(timeData: Uint8Array): { peakDb: number; rmsDb: number } {
  if (timeData.length === 0) return { peakDb: -60, rmsDb: -60 };
  let peak = 0;
  let sumSquares = 0;
  for (const sample of timeData) {
    const value = Math.abs(sample - 128) / 128;
    peak = Math.max(peak, value);
    sumSquares += value * value;
  }
  const rms = Math.sqrt(sumSquares / timeData.length);
  const toDb = (v: number) => (v <= 0 ? -60 : Math.max(-60, 20 * Math.log10(v)));
  return { peakDb: toDb(peak), rmsDb: toDb(rms) };
}
