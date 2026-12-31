import { positive } from './calculators-positive';
/** Copper resistivity ohm·m at 20 °C and temperature coefficient /°C. */
export const RHO_CU = 1.68e-8;

export const ALPHA_CU = 0.00393;

export const MIL_MM = 0.0254;

/** IPC-2221 Table 6-1 minimum conductor spacing (mm), sea level to 3050 m. */
export const SPACING_TABLE: Array<{
  maxVoltage: number;
  internal: number;
  externalUncoated: number;
  externalCoated: number;
}> = [
  { maxVoltage: 15, internal: 0.05, externalUncoated: 0.1, externalCoated: 0.05 },
  { maxVoltage: 30, internal: 0.05, externalUncoated: 0.1, externalCoated: 0.05 },
  { maxVoltage: 50, internal: 0.1, externalUncoated: 0.6, externalCoated: 0.13 },
  { maxVoltage: 100, internal: 0.2, externalUncoated: 0.6, externalCoated: 0.13 },
  { maxVoltage: 150, internal: 0.2, externalUncoated: 0.6, externalCoated: 0.4 },
  { maxVoltage: 170, internal: 0.2, externalUncoated: 1.25, externalCoated: 0.4 },
  { maxVoltage: 250, internal: 0.2, externalUncoated: 1.25, externalCoated: 0.4 },
  { maxVoltage: 300, internal: 0.2, externalUncoated: 1.25, externalCoated: 0.4 },
  { maxVoltage: 500, internal: 0.25, externalUncoated: 2.5, externalCoated: 0.8 },
];

export const E_SERIES: Record<string, number[]> = {
  E6: [1.0, 1.5, 2.2, 3.3, 4.7, 6.8],
  E12: [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  E24: [
    1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6,
    6.2, 6.8, 7.5, 8.2, 9.1,
  ],
  E96: [
    1.0, 1.02, 1.05, 1.07, 1.1, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.3, 1.33, 1.37, 1.4, 1.43,
    1.47, 1.5, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74, 1.78, 1.82, 1.87, 1.91, 1.96, 2.0, 2.05, 2.1,
    2.15, 2.21, 2.26, 2.32, 2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.8, 2.87, 2.94, 3.01, 3.09,
    3.16, 3.24, 3.32, 3.4, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12, 4.22, 4.32, 4.42, 4.53,
    4.64, 4.75, 4.87, 4.99, 5.11, 5.23, 5.36, 5.49, 5.62, 5.76, 5.9, 6.04, 6.19, 6.34, 6.49, 6.65,
    6.81, 6.98, 7.15, 7.32, 7.5, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66, 8.87, 9.09, 9.31, 9.53, 9.76,
  ],
};

export const COLOUR_DIGITS: Record<string, number> = {
  black: 0,
  brown: 1,
  red: 2,
  orange: 3,
  yellow: 4,
  green: 5,
  blue: 6,
  violet: 7,
  grey: 8,
  white: 9,
};

export const COLOUR_MULTIPLIERS: Record<string, number> = {
  ...Object.fromEntries(Object.entries(COLOUR_DIGITS).map(([name, digit]) => [name, 10 ** digit])),
  gold: 0.1,
  silver: 0.01,
};

export const COLOUR_TOLERANCES: Record<string, number> = {
  brown: 1,
  red: 2,
  green: 0.5,
  blue: 0.25,
  violet: 0.1,
  grey: 0.05,
  gold: 5,
  silver: 10,
};

export function resistorColourDecode(bands: string[]) {
  const names = bands.map((band) => band.toLowerCase());
  if (names.length !== 4 && names.length !== 5) {
    throw new RangeError('expected 4 or 5 bands');
  }
  const digitCount = names.length - 2;
  let mantissa = 0;
  for (let i = 0; i < digitCount; i++) {
    const digit = COLOUR_DIGITS[names[i] as string];
    if (digit === undefined) throw new RangeError(`invalid digit band ${names[i]}`);
    mantissa = mantissa * 10 + digit;
  }
  const multiplier = COLOUR_MULTIPLIERS[names[digitCount] as string];
  const tolerance = COLOUR_TOLERANCES[names[digitCount + 1] as string];
  if (multiplier === undefined) throw new RangeError('invalid multiplier band');
  if (tolerance === undefined) throw new RangeError('invalid tolerance band');
  const resistanceOhm = mantissa * multiplier;
  return {
    resistanceOhm,
    tolerancePercent: tolerance,
    minOhm: resistanceOhm * (1 - tolerance / 100),
    maxOhm: resistanceOhm * (1 + tolerance / 100),
  };
}

export function resistorColourEncode(input: {
  resistanceOhm: number;
  tolerancePercent: number;
  bands?: 4 | 5 | undefined;
}) {
  const resistance = positive('resistanceOhm', input.resistanceOhm);
  const bandCount = input.bands ?? 4;
  const digitCount = bandCount - 2;
  const toleranceName = Object.entries(COLOUR_TOLERANCES).find(
    ([, value]) => value === input.tolerancePercent,
  )?.[0];
  if (!toleranceName) throw new RangeError(`no colour for ${input.tolerancePercent}% tolerance`);
  const digitNames = Object.entries(COLOUR_DIGITS)
    .sort((a, b) => a[1] - b[1])
    .map(([name]) => name);
  const exponent = Math.floor(Math.log10(resistance)) - (digitCount - 1);
  const mantissa = Math.round(resistance / 10 ** exponent);
  const digits = String(mantissa).padStart(digitCount, '0');
  if (digits.length !== digitCount) throw new RangeError('value not representable in band count');
  const multiplierName = Object.entries(COLOUR_MULTIPLIERS).find(
    ([, value]) => value === 10 ** exponent,
  )?.[0];
  if (!multiplierName) throw new RangeError('multiplier out of colour range');
  return {
    bands: [
      ...digits.split('').map((digit) => digitNames[Number(digit)] as string),
      multiplierName,
      toleranceName,
    ],
    encodedOhm: mantissa * 10 ** exponent,
  };
}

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

/** Human-readable one-line summary, insertable as schematic/board text. */
export function calculatorSummary(name: string, result: Record<string, unknown>): string {
  const parts = Object.entries(result)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value))
    .map(([key, value]) => `${key}=${Number((value as number).toPrecision(4))}`);
  return `${name}: ${parts.join(' ')}`;
}
export { attenuator } from './attenuator';
export { coax } from './coax';
export { coplanarWaveguide } from './coplanar-waveguide';
export { eSeriesFinder } from './e-series-finder';
export { electricalSpacing } from './electrical-spacing';
export { fixedRegulator } from './fixed-regulator';
export { microstrip } from './microstrip';
export { rectangularWaveguide } from './rectangular-waveguide';
export { reflection } from './reflection';
export { regulatorDivider } from './regulator-divider';
export { stripline } from './stripline';
export { trackCurrentCapacity } from './track-current-capacity';
export { trackWidth } from './track-width';
export { twistedPair } from './twisted-pair';
export { viaProperties } from './via-properties';
