/** Iterative radix-2 FFT magnitude spectrum of one windowed frame. */
export function fftMagnitudes(frame: Float32Array): Float32Array {
  const size = frame.length;
  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    real[i] = (frame[i] ?? 0) * window;
  }
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j] ?? 0, real[i] ?? 0];
      [imag[i], imag[j]] = [imag[j] ?? 0, imag[i] ?? 0];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const wReal = Math.cos(angle);
    const wImag = Math.sin(angle);
    for (let i = 0; i < size; i += length) {
      let curReal = 1;
      let curImag = 0;
      for (let j = 0; j < length / 2; j++) {
        const even = i + j;
        const odd = i + j + length / 2;
        const oddReal = (real[odd] ?? 0) * curReal - (imag[odd] ?? 0) * curImag;
        const oddImag = (real[odd] ?? 0) * curImag + (imag[odd] ?? 0) * curReal;
        real[odd] = (real[even] ?? 0) - oddReal;
        imag[odd] = (imag[even] ?? 0) - oddImag;
        real[even] = (real[even] ?? 0) + oddReal;
        imag[even] = (imag[even] ?? 0) + oddImag;
        const nextReal = curReal * wReal - curImag * wImag;
        curImag = curReal * wImag + curImag * wReal;
        curReal = nextReal;
      }
    }
  }
  const magnitudes = new Float32Array(size / 2);
  for (let i = 0; i < size / 2; i++) magnitudes[i] = Math.hypot(real[i] ?? 0, imag[i] ?? 0);
  return magnitudes;
}
