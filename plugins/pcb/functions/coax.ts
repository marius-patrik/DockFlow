import { positive } from './calculators-positive';

export function coax(input: {
  innerDiameterMm: number;
  outerDiameterMm: number;
  dielectricConstant: number;
}) {
  const d = positive('innerDiameterMm', input.innerDiameterMm);
  const bigD = positive('outerDiameterMm', input.outerDiameterMm);
  const er = positive('dielectricConstant', input.dielectricConstant);
  if (bigD <= d) throw new RangeError('outerDiameterMm must exceed innerDiameterMm');
  return {
    impedanceOhm: (138 / Math.sqrt(er)) * Math.log10(bigD / d),
    capacitancePfPerM: (55.6 * er) / Math.log(bigD / d),
  };
}
