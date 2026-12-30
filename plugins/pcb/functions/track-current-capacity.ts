import { MIL_MM } from './calculators';
import { positive } from './calculators-positive';

/** Inverse of trackWidth: current capacity of an existing track. */
export function trackCurrentCapacity(input: {
  widthMm: number;
  copperThicknessUm: number;
  temperatureRiseC: number;
  layer: 'external' | 'internal';
}) {
  const widthMil = positive('widthMm', input.widthMm) / MIL_MM;
  const thicknessMil = positive('copperThicknessUm', input.copperThicknessUm) / 25.4;
  const rise = positive('temperatureRiseC', input.temperatureRiseC);
  const k = input.layer === 'external' ? 0.048 : 0.024;
  return { currentA: k * rise ** 0.44 * (widthMil * thicknessMil) ** 0.725 };
}
