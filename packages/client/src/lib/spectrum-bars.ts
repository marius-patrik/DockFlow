/** Log-spaced spectrum bars (0–1) from AnalyserNode byte frequency data. */
export function spectrumBars(frequencyData: Uint8Array, barCount: number): number[] {
  if (frequencyData.length === 0 || barCount <= 0) return [];
  const bars: number[] = [];
  for (let bar = 0; bar < barCount; bar++) {
    const start = Math.floor(frequencyData.length ** (bar / barCount)) - 1;
    const end = Math.max(start + 1, Math.floor(frequencyData.length ** ((bar + 1) / barCount)) - 1);
    let peak = 0;
    for (let i = Math.max(0, start); i < Math.min(frequencyData.length, end); i++)
      peak = Math.max(peak, frequencyData[i] ?? 0);
    bars.push(peak / 255);
  }
  return bars;
}
