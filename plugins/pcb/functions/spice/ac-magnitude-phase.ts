import type { WaveformTrace } from './spice-types';

/** Magnitude (dB) + phase (deg) series for an AC trace. */
export function acMagnitudePhase(trace: WaveformTrace): {
  magnitudeDb: number[];
  phaseDeg: number[];
} {
  const magnitudeDb: number[] = [];
  const phaseDeg: number[] = [];
  trace.values.forEach((real, index) => {
    const imag = trace.imaginary?.[index] ?? 0;
    magnitudeDb.push(20 * Math.log10(Math.max(Math.hypot(real, imag), 1e-15)));
    phaseDeg.push((Math.atan2(imag, real) * 180) / Math.PI);
  });
  return { magnitudeDb, phaseDeg };
}
