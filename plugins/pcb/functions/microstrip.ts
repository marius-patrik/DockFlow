import { positive } from './calculators-positive';

/** Hammerstad–Jensen microstrip analysis. */
export function microstrip(input: {
  widthMm: number;
  heightMm: number;
  thicknessUm?: number | undefined;
  dielectricConstant: number;
  frequencyGhz?: number | undefined;
}) {
  const w = positive('widthMm', input.widthMm);
  const h = positive('heightMm', input.heightMm);
  const er = positive('dielectricConstant', input.dielectricConstant);
  const t = (input.thicknessUm ?? 35) / 1000;
  const wEff = w + (t / Math.PI) * Math.log((4 * Math.PI * w) / t + 1);
  const u = wEff / h;
  const eEff =
    (er + 1) / 2 + ((er - 1) / 2) * ((1 + 12 / u) ** -0.5 + (u <= 1 ? 0.04 * (1 - u) ** 2 : 0));
  const z0 =
    u <= 1
      ? (60 / Math.sqrt(eEff)) * Math.log(8 / u + u / 4)
      : (120 * Math.PI) / (Math.sqrt(eEff) * (u + 1.393 + 0.667 * Math.log(u + 1.444)));
  const freq = input.frequencyGhz ?? 1;
  positive('frequencyGhz', freq);
  return {
    impedanceOhm: z0,
    effectiveDielectric: eEff,
    propagationDelayPsPerMm: (Math.sqrt(eEff) / 299.792458) * 1000,
    wavelengthMm: 299.792458 / (freq * Math.sqrt(eEff)),
  };
}
