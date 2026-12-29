/**
 * PCB calculators (.agents/notes/requirements/kicad.md §8, slice 4). Pure functions:
 * the server exposes them as `kicad.calculator.*` (auto-MCP) and the
 * panel echoes them locally for latency. All inputs SI-ish with units
 * in the field names; invalid inputs throw RangeError.
 */

const positive = (name: string, value: number) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be > 0`);
  return value;
};
const nonNegative = (name: string, value: number) => {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be >= 0`);
  return value;
};

/** Copper resistivity ohm·m at 20 °C and temperature coefficient /°C. */
const RHO_CU = 1.68e-8;
const ALPHA_CU = 0.00393;
const MIL_MM = 0.0254;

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

export function viaProperties(input: {
  drillMm: number;
  platingThicknessUm: number;
  boardThicknessMm: number;
  temperatureRiseC?: number | undefined;
}) {
  const drill = positive('drillMm', input.drillMm);
  const plating = positive('platingThicknessUm', input.platingThicknessUm) / 1000;
  const height = positive('boardThicknessMm', input.boardThicknessMm);
  const barrelAreaMm2 = Math.PI * ((drill / 2 + plating) ** 2 - (drill / 2) ** 2);
  const resistanceOhm = (RHO_CU * (height / 1000)) / (barrelAreaMm2 / 1e6);
  // IPC-2221 with the barrel unwrapped to an equivalent track width.
  const { currentA } = trackCurrentCapacity({
    widthMm: Math.PI * drill,
    copperThicknessUm: plating * 1000,
    temperatureRiseC: input.temperatureRiseC ?? 10,
    layer: 'internal',
  });
  const heightIn = height / 25.4;
  const drillIn = drill / 25.4;
  const inductanceNh = 5.08 * heightIn * (Math.log((4 * heightIn) / drillIn) + 1);
  return { barrelAreaMm2, resistanceOhm, currentCapacityA: currentA, inductanceNh };
}

/** IPC-2221 Table 6-1 minimum conductor spacing (mm), sea level to 3050 m. */
const SPACING_TABLE: Array<{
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

export function electricalSpacing(input: {
  voltageV: number;
  location: 'internal' | 'externalUncoated' | 'externalCoated';
}) {
  const voltage = positive('voltageV', input.voltageV);
  const row = SPACING_TABLE.find((entry) => voltage <= entry.maxVoltage);
  if (!row) {
    // Above 500 V IPC-2221 is linear: 0.00305 mm/V internal/coated,
    // 0.005 mm/V external uncoated (above the 500 V base spacing).
    const perVolt = input.location === 'externalUncoated' ? 0.005 : 0.00305;
    const base = SPACING_TABLE[SPACING_TABLE.length - 1]?.[input.location] ?? 0;
    return { spacingMm: base + perVolt * (voltage - 500), tableRowMaxVoltage: null };
  }
  return { spacingMm: row[input.location], tableRowMaxVoltage: row.maxVoltage };
}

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

/** Rectangular waveguide TE10 mode. */
export function rectangularWaveguide(input: {
  broadWallMm: number;
  narrowWallMm: number;
  frequencyGhz: number;
}) {
  const a = positive('broadWallMm', input.broadWallMm) / 1000;
  const b = positive('narrowWallMm', input.narrowWallMm) / 1000;
  const f = positive('frequencyGhz', input.frequencyGhz) * 1e9;
  const c = 299792458;
  const cutoffHz = c / (2 * a);
  const cutoffTe20Hz = c / a;
  const cutoffTe01Hz = c / (2 * b);
  const propagates = f > cutoffHz;
  const guideWavelengthM = propagates
    ? c / f / Math.sqrt(1 - (cutoffHz / f) ** 2)
    : Number.POSITIVE_INFINITY;
  return {
    cutoffTe10Ghz: cutoffHz / 1e9,
    cutoffTe20Ghz: cutoffTe20Hz / 1e9,
    cutoffTe01Ghz: cutoffTe01Hz / 1e9,
    propagates,
    guideWavelengthMm: guideWavelengthM * 1000,
    waveImpedanceOhm: propagates ? 376.73 / Math.sqrt(1 - (cutoffHz / f) ** 2) : null,
  };
}

export function attenuator(input: {
  topology: 'pi' | 't' | 'bridged-t';
  attenuationDb: number;
  impedanceOhm: number;
}) {
  const db = positive('attenuationDb', input.attenuationDb);
  const z = positive('impedanceOhm', input.impedanceOhm);
  const ratio = 10 ** (db / 20);
  if (input.topology === 'pi') {
    return {
      topology: input.topology,
      shuntOhm: (z * (ratio + 1)) / (ratio - 1),
      seriesOhm: (z * (ratio * ratio - 1)) / (2 * ratio),
    };
  }
  if (input.topology === 't') {
    return {
      topology: input.topology,
      seriesOhm: (z * (ratio - 1)) / (ratio + 1),
      shuntOhm: (2 * z * ratio) / (ratio * ratio - 1),
    };
  }
  return {
    topology: input.topology,
    seriesOhm: z,
    bridgeOhm: z * (ratio - 1),
    shuntOhm: z / (ratio - 1),
  };
}

export function reflection(input: {
  vswr?: number | undefined;
  returnLossDb?: number | undefined;
}) {
  if (input.vswr !== undefined) {
    const vswr = positive('vswr', input.vswr);
    if (vswr < 1) throw new RangeError('vswr must be >= 1');
    const gamma = (vswr - 1) / (vswr + 1);
    return {
      gamma,
      returnLossDb: gamma === 0 ? Number.POSITIVE_INFINITY : -20 * Math.log10(gamma),
      reflectedPowerPercent: gamma * gamma * 100,
      mismatchLossDb: -10 * Math.log10(1 - gamma * gamma),
    };
  }
  const rl = nonNegative('returnLossDb', input.returnLossDb ?? 0);
  const gamma = 10 ** (-rl / 20);
  return {
    gamma,
    vswr: (1 + gamma) / (1 - gamma),
    reflectedPowerPercent: gamma * gamma * 100,
    mismatchLossDb: -10 * Math.log10(1 - gamma * gamma),
  };
}

/** LM317 / adjustable LDO divider: Vout = Vref·(1 + R2/R1) + Iadj·R2. */
export function regulatorDivider(input: {
  referenceV: number;
  targetOutputV: number;
  r1Ohm: number;
  adjustCurrentUa?: number | undefined;
}) {
  const vref = positive('referenceV', input.referenceV);
  const vout = positive('targetOutputV', input.targetOutputV);
  const r1 = positive('r1Ohm', input.r1Ohm);
  const iadj = (input.adjustCurrentUa ?? 50) / 1e6;
  if (vout <= vref) throw new RangeError('targetOutputV must exceed referenceV');
  const r2 = (vout - vref) / (vref / r1 + iadj);
  return { r2Ohm: r2, dividerCurrentMa: (vref / r1) * 1000 };
}

export function fixedRegulator(input: { part: string; inputV: number; loadCurrentA: number }) {
  const outputs: Record<string, number> = {
    '7805': 5,
    '7806': 6,
    '7808': 8,
    '7809': 9,
    '7810': 10,
    '7812': 12,
    '7815': 15,
    '7818': 18,
    '7824': 24,
    '7905': -5,
    '7912': -12,
    '7915': -15,
  };
  const outputV = outputs[input.part.replace(/^LM/i, '')];
  if (outputV === undefined) throw new RangeError(`unknown fixed regulator ${input.part}`);
  const inputV = positive('inputV', input.inputV);
  const current = nonNegative('loadCurrentA', input.loadCurrentA);
  const dropoutV = inputV - Math.abs(outputV);
  return {
    outputV,
    dropoutV,
    headroomOk: dropoutV >= 2,
    dissipationW: dropoutV * current,
  };
}

const E_SERIES: Record<string, number[]> = {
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

export function eSeriesValues(series: string): number[] {
  const base = E_SERIES[series];
  if (!base) throw new RangeError(`unknown E series ${series}`);
  const values: number[] = [];
  for (let decade = -1; decade <= 7; decade++) {
    for (const mantissa of base) values.push(mantissa * 10 ** decade);
  }
  return values;
}

/** Nearest single / series-pair / parallel-pair E-series combination. */
export function eSeriesFinder(input: { targetOhm: number; series?: string | undefined }) {
  const target = positive('targetOhm', input.targetOhm);
  const values = eSeriesValues(input.series ?? 'E24');
  const near = values.filter((value) => value >= target / 20 && value <= target * 20);
  let best: {
    kind: string;
    resistorsOhm: number[];
    totalOhm: number;
    errorPercent: number;
  } | null = null;
  const consider = (kind: string, resistors: number[], total: number) => {
    const errorPercent = ((total - target) / target) * 100;
    if (!best || Math.abs(errorPercent) < Math.abs(best.errorPercent)) {
      best = { kind, resistorsOhm: resistors, totalOhm: total, errorPercent };
    }
  };
  for (const a of near) {
    consider('single', [a], a);
    for (const b of near) {
      if (b < a) continue;
      consider('series', [a, b], a + b);
      consider('parallel', [a, b], (a * b) / (a + b));
    }
  }
  const found = best as {
    kind: string;
    resistorsOhm: number[];
    totalOhm: number;
    errorPercent: number;
  } | null;
  if (!found) throw new RangeError('no combination found');
  return found;
}

const COLOUR_DIGITS: Record<string, number> = {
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
const COLOUR_MULTIPLIERS: Record<string, number> = {
  ...Object.fromEntries(Object.entries(COLOUR_DIGITS).map(([name, digit]) => [name, 10 ** digit])),
  gold: 0.1,
  silver: 0.01,
};
const COLOUR_TOLERANCES: Record<string, number> = {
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
