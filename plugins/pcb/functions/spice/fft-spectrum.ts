/** Radix-2 FFT magnitude spectrum of a uniformly sampled trace. */
export function fftSpectrum(
  sweep: number[],
  values: number[],
): Array<{ frequency: number; magnitudeDb: number }> {
  const count = values.length;
  if (count < 4 || sweep.length < 2) return [];
  let size = 1;
  while (size * 2 <= count) size *= 2;
  const dt = ((sweep[sweep.length - 1] as number) - (sweep[0] as number)) / (count - 1);
  if (!(dt > 0)) return [];
  const mean = values.reduce((sum, value) => sum + value, 0) / count;
  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
    real[i] = ((values[i] ?? 0) - mean) * window;
  }
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j] as number, real[i] as number];
      [imag[i], imag[j]] = [imag[j] as number, imag[i] as number];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < size; i += length) {
      let cwr = 1;
      let cwi = 0;
      for (let k = 0; k < length / 2; k++) {
        const ur = real[i + k] as number;
        const ui = imag[i + k] as number;
        const vr =
          (real[i + k + length / 2] as number) * cwr - (imag[i + k + length / 2] as number) * cwi;
        const vi =
          (real[i + k + length / 2] as number) * cwi + (imag[i + k + length / 2] as number) * cwr;
        real[i + k] = ur + vr;
        imag[i + k] = ui + vi;
        real[i + k + length / 2] = ur - vr;
        imag[i + k + length / 2] = ui - vi;
        [cwr, cwi] = [cwr * wr - cwi * wi, cwr * wi + cwi * wr];
      }
    }
  }
  const spectrum: Array<{ frequency: number; magnitudeDb: number }> = [];
  for (let bin = 1; bin < size / 2; bin++) {
    const magnitude = (2 * Math.hypot(real[bin] as number, imag[bin] as number)) / (size * 0.5);
    spectrum.push({
      frequency: bin / (size * dt),
      magnitudeDb: 20 * Math.log10(Math.max(magnitude, 1e-15)),
    });
  }
  return spectrum;
}
