/**
 * Aggregate linear FFT magnitude bins (0..255) into `bars` log-spaced
 * bands between ~30 Hz and Nyquist, normalised 0..1. Log spacing is
 * what makes a spectrum look musical instead of all-bass.
 */
export function spectrumBars(
  bins: ArrayLike<number>,
  bars: number,
  sampleRate = 48000,
  fftSize = 2048,
): number[] {
  const count = Math.max(1, Math.min(256, Math.floor(bars)));
  const out = new Array<number>(count).fill(0);
  if (!bins.length) return out;
  const hzPerBin = sampleRate / fftSize;
  const minHz = 30;
  const maxHz = sampleRate / 2;
  for (let bar = 0; bar < count; bar++) {
    const startHz = minHz * (maxHz / minHz) ** (bar / count);
    const endHz = minHz * (maxHz / minHz) ** ((bar + 1) / count);
    const startBin = Math.max(0, Math.floor(startHz / hzPerBin));
    const endBin = Math.min(bins.length, Math.max(startBin + 1, Math.ceil(endHz / hzPerBin)));
    let peak = 0;
    for (let bin = startBin; bin < endBin; bin++) peak = Math.max(peak, bins[bin] ?? 0);
    out[bar] = Math.min(1, peak / 255);
  }
  return out;
}
