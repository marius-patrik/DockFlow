import { ALPHA_CU, MIL_MM, RHO_CU } from './calculators';
import { nonNegative } from './calculators-non-negative';
import { positive } from './calculators-positive';

/** IPC-2221 track sizing: I = k · ΔT^0.44 · A^0.725 (A in mil²). */
export function trackWidth(input: {
  currentA: number;
  temperatureRiseC: number;
  copperThicknessUm: number;
  layer: 'external' | 'internal';
  lengthMm?: number | undefined;
  ambientC?: number | undefined;
}) {
  const current = positive('currentA', input.currentA);
  const rise = positive('temperatureRiseC', input.temperatureRiseC);
  const thicknessUm = positive('copperThicknessUm', input.copperThicknessUm);
  const k = input.layer === 'external' ? 0.048 : 0.024;
  const areaMil2 = (current / (k * rise ** 0.44)) ** (1 / 0.725);
  const thicknessMil = thicknessUm / 25.4;
  const widthMm = (areaMil2 / thicknessMil) * MIL_MM;
  const lengthMm = input.lengthMm ?? 0;
  nonNegative('lengthMm', lengthMm);
  const tempC = (input.ambientC ?? 25) + rise;
  const rho = RHO_CU * (1 + ALPHA_CU * (tempC - 20));
  const resistanceOhm = (rho * (lengthMm / 1000)) / ((widthMm / 1000) * (thicknessUm / 1e6));
  return {
    widthMm,
    widthMil: widthMm / MIL_MM,
    areaMil2,
    resistanceOhm,
    voltageDropV: resistanceOhm * current,
    powerW: resistanceOhm * current * current,
  };
}
