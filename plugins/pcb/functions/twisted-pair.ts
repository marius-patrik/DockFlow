import { positive } from './calculators-positive';

export function twistedPair(input: {
  wireDiameterMm: number;
  separationMm: number;
  dielectricConstant: number;
}) {
  const d = positive('wireDiameterMm', input.wireDiameterMm);
  const s = positive('separationMm', input.separationMm);
  const er = positive('dielectricConstant', input.dielectricConstant);
  if (s <= d) throw new RangeError('separationMm must exceed wireDiameterMm');
  return { impedanceOhm: (276 / Math.sqrt(er)) * Math.log10((2 * s) / d) };
}
