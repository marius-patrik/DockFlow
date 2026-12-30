import { positive } from './calculators-positive';

/** Coplanar waveguide with ground (conformal-mapping approximation). */
export function coplanarWaveguide(input: {
  widthMm: number;
  gapMm: number;
  heightMm: number;
  dielectricConstant: number;
  grounded: boolean;
}) {
  const w = positive('widthMm', input.widthMm);
  const gap = positive('gapMm', input.gapMm);
  const h = positive('heightMm', input.heightMm);
  const er = positive('dielectricConstant', input.dielectricConstant);
  const k = w / (w + 2 * gap);
  const k1 = Math.sinh((Math.PI * w) / (4 * h)) / Math.sinh((Math.PI * (w + 2 * gap)) / (4 * h));
  const ratio = (k: number) => {
    const kp = Math.sqrt(1 - k * k);
    // Hilberg approximation of K(k)/K(k').
    return k <= Math.SQRT1_2
      ? Math.PI / Math.log(2 * ((1 + Math.sqrt(kp)) / (1 - Math.sqrt(kp))))
      : Math.log(2 * ((1 + Math.sqrt(k)) / (1 - Math.sqrt(k)))) / Math.PI;
  };
  const eEff = 1 + ((er - 1) / 2) * (ratio(k1) / ratio(k));
  const z0 = (30 * Math.PI) / (Math.sqrt(eEff) * ratio(k)) / (input.grounded ? 1.15 : 1);
  return { impedanceOhm: z0, effectiveDielectric: eEff };
}
