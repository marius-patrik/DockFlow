import { RHO_CU } from './calculators';
import { positive } from './calculators-positive';

export function rfConversions(input: {
  frequencyMhz: number;
  powerDbm?: number | undefined;
  dielectricConstant?: number | undefined;
}) {
  const freqHz = positive('frequencyMhz', input.frequencyMhz) * 1e6;
  const er = input.dielectricConstant ?? 1;
  positive('dielectricConstant', er);
  const wavelengthMm = (299792458 / freqHz / Math.sqrt(er)) * 1000;
  const skinDepthUm = Math.sqrt(RHO_CU / (Math.PI * freqHz * 4 * Math.PI * 1e-7)) * 1e6;
  const dbm = input.powerDbm ?? 0;
  const watts = 10 ** ((dbm - 30) / 10);
  return {
    wavelengthMm,
    quarterWaveMm: wavelengthMm / 4,
    skinDepthUm,
    powerW: watts,
    powerMw: watts * 1000,
    voltageRms50Ohm: Math.sqrt(watts * 50),
  };
}
