import { positive } from './calculators-positive';

/** Symmetric stripline (IPC-2141 closed form). */
export function stripline(input: {
  widthMm: number;
  planeSpacingMm: number;
  thicknessUm?: number | undefined;
  dielectricConstant: number;
}) {
  const w = positive('widthMm', input.widthMm);
  const b = positive('planeSpacingMm', input.planeSpacingMm);
  const er = positive('dielectricConstant', input.dielectricConstant);
  const t = (input.thicknessUm ?? 35) / 1000;
  const z0 = (60 / Math.sqrt(er)) * Math.log((1.9 * b) / (0.8 * w + t));
  return {
    impedanceOhm: z0,
    propagationDelayPsPerMm: (Math.sqrt(er) / 299.792458) * 1000,
  };
}
