import { positive } from './calculators-positive';

/** IPC-7351 chip land pattern by density level (A most, C least material). */
export function chipLandPattern(input: {
  bodyLengthMm: number;
  bodyWidthMm: number;
  terminalLengthMm: number;
  density: 'A' | 'B' | 'C';
}) {
  const length = positive('bodyLengthMm', input.bodyLengthMm);
  const width = positive('bodyWidthMm', input.bodyWidthMm);
  const terminal = positive('terminalLengthMm', input.terminalLengthMm);
  const toe = { A: 0.55, B: 0.35, C: 0.15 }[input.density];
  const heel = { A: 0.45, B: 0.35, C: 0.25 }[input.density];
  const side = { A: 0.05, B: 0.0, C: -0.05 }[input.density];
  const padLengthMm = terminal + toe + heel;
  const padWidthMm = width + 2 * side;
  const gapMm = length - 2 * terminal - 2 * heel;
  const centreSpacingMm = gapMm + padLengthMm;
  return { padLengthMm, padWidthMm, gapMm, centreSpacingMm, toeMm: toe, heelMm: heel };
}
