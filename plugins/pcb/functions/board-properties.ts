import { positive } from './calculators-positive';

export function boardProperties(input: {
  widthMm: number;
  heightMm: number;
  copperThicknessUm: number;
  coveragePercent?: number | undefined;
  padDiameterMm?: number | undefined;
  drillMm?: number | undefined;
  etchDepthUm?: number | undefined;
  etchUndercutUm?: number | undefined;
}) {
  const width = positive('widthMm', input.widthMm);
  const height = positive('heightMm', input.heightMm);
  const thickness = positive('copperThicknessUm', input.copperThicknessUm);
  const coverage = input.coveragePercent ?? 100;
  if (coverage < 0 || coverage > 100) throw new RangeError('coveragePercent must be 0-100');
  const areaMm2 = width * height;
  const copperVolumeMm3 = areaMm2 * (thickness / 1000) * (coverage / 100);
  const copperWeightG = copperVolumeMm3 * 0.00896;
  const annularRingMm =
    input.padDiameterMm !== undefined && input.drillMm !== undefined
      ? (positive('padDiameterMm', input.padDiameterMm) - positive('drillMm', input.drillMm)) / 2
      : null;
  const etchFactor =
    input.etchDepthUm !== undefined && input.etchUndercutUm !== undefined
      ? positive('etchDepthUm', input.etchDepthUm) /
        positive('etchUndercutUm', input.etchUndercutUm)
      : null;
  return { areaMm2, areaCm2: areaMm2 / 100, copperWeightG, annularRingMm, etchFactor };
}
