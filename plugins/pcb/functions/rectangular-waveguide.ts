import { positive } from './calculators-positive';

/** Rectangular waveguide TE10 mode. */
export function rectangularWaveguide(input: {
  broadWallMm: number;
  narrowWallMm: number;
  frequencyGhz: number;
}) {
  const a = positive('broadWallMm', input.broadWallMm) / 1000;
  const b = positive('narrowWallMm', input.narrowWallMm) / 1000;
  const f = positive('frequencyGhz', input.frequencyGhz) * 1e9;
  const c = 299792458;
  const cutoffHz = c / (2 * a);
  const cutoffTe20Hz = c / a;
  const cutoffTe01Hz = c / (2 * b);
  const propagates = f > cutoffHz;
  const guideWavelengthM = propagates
    ? c / f / Math.sqrt(1 - (cutoffHz / f) ** 2)
    : Number.POSITIVE_INFINITY;
  return {
    cutoffTe10Ghz: cutoffHz / 1e9,
    cutoffTe20Ghz: cutoffTe20Hz / 1e9,
    cutoffTe01Ghz: cutoffTe01Hz / 1e9,
    propagates,
    guideWavelengthMm: guideWavelengthM * 1000,
    waveImpedanceOhm: propagates ? 376.73 / Math.sqrt(1 - (cutoffHz / f) ** 2) : null,
  };
}
