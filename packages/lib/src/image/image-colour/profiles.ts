/**
 * Authored CMYK/gray ICC profiles + LUT parse/apply (PLAN 27).
 *
 * Dockflow authors CMYK output profiles (device class `prtr`, Lab
 * PCS) and gray profiles (`mntr`, XYZ PCS, kTRC) whose A2B/B2A
 * transforms are baked into LUT tags — lut16 (`mft2`, ICC v2) by
 * default, lutAtoB/lutBtoA (`mAB`/`mBA`, ICC v4) when configured.
 * The ink model is generic and stated: ink over paper with a
 * dot-gain curve and paper-white scaling for CMYK (solid ink
 * colours, GCR/UCR separation, black-generation curve, UCA and a
 * spot ink colour with its own dot gain on the K plate are
 * build-time options baked into the LUTs), gamma/dot-gain
 * reflectance for gray; dot gain, ink limit, GCR, gamma, grid size,
 * header intent/platform and LUT encoding are build-time options.
 * Custom RGB matrix profiles carry configurable primaries, white
 * point and gamma, and conversion reads those tags back.
 *
 * Conversion reads the LUT inside the profile, so a customised
 * build converts by its own table. Only recognised authored
 * profiles convert: a profile Dockflow did not author (unknown
 * name, or a CMYK/gray name without a parseable authored LUT)
 * refuses by name instead of guessing its primaries. LUT parsing
 * covers mft1, mft2, mAB and mBA (curv/para curves, matrix, CLUT
 * multilinear interpolation).
 */
import {
  type AuthoredProfileId,
  type AuthoredProfileOptions,
  CMYK_PROFILES,
  CUSTOM_RGB_PROFILE,
  cmykProfile,
  DEFAULT_INK_COLOURS,
  GRAY_PROFILES,
  grayProfile,
  type InkColours,
  WORKING_SPACES,
  workingSpace,
} from '@dockflow/lib/image/image-colour/catalogue';
import {
  assembleIccProfile,
  buildIccProfile,
  iccCurveTag,
  iccDescTag,
  iccMlucTag,
  iccS15Fixed16,
  iccSig,
  iccTagData,
  iccTextTag,
  iccU32be,
  iccXyzTag,
  PCS_ILLUMINANT,
  parseIccProfile,
} from '@dockflow/lib/image/image-colour/icc';
import {
  convertRgb,
  invertColourMatrix,
  labToXyz,
  type RenderingIntent,
  rgbToXyz,
  spaceMatrix,
  xyzToLab,
  xyzToRgb,
} from '@dockflow/lib/image/image-colour/maths';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

// --- PCS encodings (normalised 0..1 as stored in LUT tables) --------
// Lab: L 0..100, a/b -128..127. XYZ: u1Fixed15, 1.0 at 0x8000.
const labToPcs = ([l, a, b]: [number, number, number]): [number, number, number] => [
  clamp01(l / 100),
  clamp01((a + 128) / 255),
  clamp01((b + 128) / 255),
];
const pcsToLab = ([l, a, b]: number[]): [number, number, number] => [
  (l ?? 0) * 100,
  (a ?? 0) * 255 - 128,
  (b ?? 0) * 255 - 128,
];
const xyzToPcs = (xyz: [number, number, number]): [number, number, number] =>
  xyz.map((v) => clamp01((v * 32768) / 65535)) as [number, number, number];
const pcsToXyz = (pcs: number[]): [number, number, number] =>
  pcs.map((v) => ((v ?? 0) * 65535) / 32768) as [number, number, number];

// --- LUT tag building -------------------------------------------------

type LutFn = (input: number[]) => number[];

const u16be = (v: number): number[] => {
  const n = Math.round(clamp01(v) * 65535);
  return [(n >> 8) & 255, n & 255];
};
const pad4 = (bytes: number[]): number[] => {
  while (bytes.length % 4) bytes.push(0);
  return bytes;
};

/** CLUT samples in ICC order: first input channel varies slowest. */
function clutSamples(inputChannels: number, grid: number, fn: LutFn): { values: number[] } {
  const values: number[] = [];
  const total = grid ** inputChannels;
  for (let index = 0; index < total; index++) {
    const input: number[] = [];
    let rest = index;
    for (let ch = inputChannels - 1; ch >= 0; ch--) {
      input[ch] = (rest % grid) / (grid - 1);
      rest = Math.floor(rest / grid);
    }
    values.push(...fn(input));
  }
  return { values };
}

const IDENTITY_MATRIX = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function buildMft2(
  inputChannels: number,
  outputChannels: number,
  grid: number,
  fn: LutFn,
  inputCurveExponent = 1,
  inputCurveScale = 1,
): number[] {
  const tableEntries = 256;
  const identityTable = Array.from({ length: tableEntries }, (_, i) => i / (tableEntries - 1));
  const inputTable = identityTable.map((v) => clamp01((inputCurveScale * v) ** inputCurveExponent));
  const clutFn: LutFn =
    inputCurveExponent === 1
      ? fn
      : (input) => fn(input.map((v) => v ** (1 / inputCurveExponent) / inputCurveScale));
  const bytes: number[] = [
    ...iccSig('mft2'),
    0,
    0,
    0,
    0,
    inputChannels,
    outputChannels,
    grid,
    0,
    ...IDENTITY_MATRIX.flatMap(iccS15Fixed16),
    (tableEntries >> 8) & 255,
    tableEntries & 255,
    (tableEntries >> 8) & 255,
    tableEntries & 255,
  ];
  for (let ch = 0; ch < inputChannels; ch++) bytes.push(...inputTable.flatMap(u16be));
  bytes.push(...clutSamples(inputChannels, grid, clutFn).values.flatMap(u16be));
  for (let ch = 0; ch < outputChannels; ch++) bytes.push(...identityTable.flatMap(u16be));
  return pad4(bytes);
}

const identityCurve = (): number[] => [...iccSig('curv'), 0, 0, 0, 0, 0, 0, 0, 0];
/** Sampled power curve, for linearising a CLUT input stage. */
const powerCurve = (exponent: number, scale = 1): number[] => {
  if (exponent === 1) return identityCurve();
  const entries = 256;
  const bytes: number[] = [...iccSig('curv'), 0, 0, 0, 0, ...iccU32be(entries)];
  for (let i = 0; i < entries; i++)
    bytes.push(...u16be(clamp01((scale * (i / (entries - 1))) ** exponent)));
  return bytes;
};

/**
 * lutAtoB (`mAB`) / lutBtoA (`mBA`) with identity A/B/M curves and
 * identity matrix; the CLUT carries the transform. The matrix stage
 * is present only for XYZ PCS, as the spec requires.
 */
function buildMab(
  direction: 'A2B' | 'B2A',
  inputChannels: number,
  outputChannels: number,
  grid: number,
  fn: LutFn,
  includeMatrix: boolean,
  inputCurveExponent = 1,
  inputCurveScale = 1,
): number[] {
  const deviceChannels = direction === 'A2B' ? inputChannels : outputChannels;
  const pcsChannels = direction === 'A2B' ? outputChannels : inputChannels;
  // The curve stage feeding the CLUT carries the input curve:
  // A curves for A2B, B curves for B2A.
  const bCurves = pad4(
    Array.from({ length: pcsChannels }, () =>
      direction === 'B2A' ? powerCurve(inputCurveExponent, inputCurveScale) : identityCurve(),
    ).flat(),
  );
  const clutFn: LutFn =
    inputCurveExponent === 1
      ? fn
      : (input) => fn(input.map((v) => v ** (1 / inputCurveExponent) / inputCurveScale));
  const matrix = includeMatrix ? pad4([...IDENTITY_MATRIX, 0, 0, 0].flatMap(iccS15Fixed16)) : [];
  const mCurves = includeMatrix
    ? pad4([identityCurve(), identityCurve(), identityCurve()].flat())
    : [];
  const clut = pad4([
    ...Array.from({ length: 16 }, (_, i) => (i < inputChannels ? grid : 0)),
    2, // CLUT precision: 16-bit
    0,
    0,
    0,
    ...clutSamples(inputChannels, grid, clutFn).values.flatMap(u16be),
  ]);
  const aCurves = pad4(
    Array.from({ length: deviceChannels }, () =>
      direction === 'A2B' ? powerCurve(inputCurveExponent, inputCurveScale) : identityCurve(),
    ).flat(),
  );
  const headerSize = 32;
  const bOffset = headerSize;
  const matrixOffset = includeMatrix ? bOffset + bCurves.length : 0;
  const mOffset = includeMatrix ? matrixOffset + matrix.length : 0;
  const clutOffset = bOffset + bCurves.length + matrix.length + mCurves.length;
  const aOffset = clutOffset + clut.length;
  return [
    ...iccSig(direction === 'A2B' ? 'mAB ' : 'mBA '),
    0,
    0,
    0,
    0,
    inputChannels,
    outputChannels,
    0,
    0,
    ...iccU32be(bOffset),
    ...iccU32be(matrixOffset),
    ...iccU32be(mOffset),
    ...iccU32be(clutOffset),
    ...iccU32be(aOffset),
    ...bCurves,
    ...matrix,
    ...mCurves,
    ...clut,
    ...aCurves,
  ];
}

function buildLutTag(
  options: AuthoredProfileOptions,
  direction: 'A2B' | 'B2A',
  inputChannels: number,
  outputChannels: number,
  grid: number,
  fn: LutFn,
  pcsIsXyz: boolean,
  inputCurveExponent = 1,
  inputCurveScale = 1,
): number[] {
  return options.lutType === 'mAB'
    ? buildMab(
        direction,
        inputChannels,
        outputChannels,
        grid,
        fn,
        pcsIsXyz,
        inputCurveExponent,
        inputCurveScale,
      )
    : buildMft2(inputChannels, outputChannels, grid, fn, inputCurveExponent, inputCurveScale);
}

// --- Ink models -------------------------------------------------------

/** Dot gain: ink `v` prints as v + gain at the 50% tone. */
const applyDotGain = (v: number, gain: number) => clamp01(v + 4 * gain * v * (1 - v));
function removeDotGain(v: number, gain: number): number {
  if (gain <= 0) return clamp01(v);
  // Solve v = x + 4g·x(1−x) for x in 0..1 (monotonic for g ≤ 0.5).
  const a = 1 + 4 * gain;
  return clamp01((a - Math.sqrt(Math.max(0, a * a - 16 * gain * clamp01(v)))) / (8 * gain));
}

interface CmykModel {
  dotGain: number;
  inkLimit: number;
  gcr: number;
  paperWhite: [number, number, number];
  inkColours: InkColours;
  separation: 'gcr' | 'ucr';
  ucr: number;
  blackGeneration: number;
  uca: number;
  spotInkColour: [number, number, number];
  spotDotGain: number;
}

const inkReflectance = (
  colour: [number, number, number],
  amount: number,
): [number, number, number] =>
  colour.map((v) => 1 - amount * (1 - clamp01(v / 255))) as [number, number, number];

/** CMYK ink fractions (0..1) to Lab (D50) through the generic model. */
function cmykToLab(cmyk: number[], model: CmykModel): [number, number, number] {
  const gains = [model.dotGain, model.dotGain, model.dotGain, model.spotDotGain];
  const inks = [
    model.inkColours.cyan,
    model.inkColours.magenta,
    model.inkColours.yellow,
    model.spotInkColour,
  ];
  const rgb: [number, number, number] = [255, 255, 255];
  cmyk.forEach((v, i) => {
    const amount = applyDotGain(clamp01(v), gains[i] ?? model.dotGain);
    const factor = inkReflectance(inks[i] ?? [0, 0, 0], amount);
    rgb[0] *= factor[0];
    rgb[1] *= factor[1];
    rgb[2] *= factor[2];
  });
  const xyz = rgbToXyz(rgb, 'srgb');
  return xyzToLab([
    xyz[0] * model.paperWhite[0],
    xyz[1] * model.paperWhite[1],
    xyz[2] * model.paperWhite[2],
  ]);
}

/**
 * Lab (D50) to CMYK ink fractions: separation (GCR everywhere, or
 * UCR only where the colour is near-neutral), black-generation
 * curve shaping, UCA in shadow neutrals, then the total ink limit.
 * The separation inverts the naive ink-over-paper rendering;
 * custom solid ink colours shape the A2B rendering table.
 */
function labToCmyk(lab: [number, number, number], model: CmykModel): number[] {
  const xyz = labToXyz(lab);
  const rgb = xyzToRgb(
    [xyz[0] / model.paperWhite[0], xyz[1] / model.paperWhite[1], xyz[2] / model.paperWhite[2]],
    'srgb',
  );
  const [rn, gn, bn] = rgb.map((v) => v / 255);
  const cmy0 = [1 - (rn ?? 0), 1 - (gn ?? 0), 1 - (bn ?? 0)];
  const grey = Math.min(...cmy0);
  const spread = Math.max(...cmy0) - grey;
  const neutrality = grey > 0 ? clamp01(1 - spread / Math.max(grey, spread, 1e-9)) : 0;
  const strength = model.separation === 'ucr' ? model.ucr * neutrality : model.gcr;
  // Black generation: 0.5 is linear, lower holds black back in the
  // mid-tones (light generation), higher brings it in early (heavy).
  const shaped = (grey * strength) ** (1.5 - model.blackGeneration);
  const k = model.blackGeneration === 0.5 ? grey * strength : shaped;
  const denom = 1 - k || 1;
  let c = ((cmy0[0] ?? 0) - k) / denom;
  let m = ((cmy0[1] ?? 0) - k) / denom;
  let y = ((cmy0[2] ?? 0) - k) / denom;
  if (model.uca > 0) {
    const add = model.uca * k * k * neutrality;
    c += add;
    m += add;
    y += add;
  }
  const total = c + m + y + k;
  if (total > model.inkLimit && total > k) {
    const scale = Math.max(0, (model.inkLimit - k) / (total - k));
    c *= scale;
    m *= scale;
    y *= scale;
  }
  const gains = [model.dotGain, model.dotGain, model.dotGain, model.spotDotGain];
  return [c, m, y, k].map((v, i) => removeDotGain(clamp01(v), gains[i] ?? model.dotGain));
}

interface GrayModel {
  gamma: number;
  dotGain: number;
}

/** Gray ink fraction (0 = paper white, 1 = black) to XYZ (D50). */
function grayToXyz(gray: number, model: GrayModel): [number, number, number] {
  const ink = applyDotGain(clamp01(gray), model.dotGain);
  const y = (1 - ink) ** model.gamma;
  return [PCS_ILLUMINANT[0] * y, PCS_ILLUMINANT[1] * y, PCS_ILLUMINANT[2] * y];
}

function xyzToGray(xyz: [number, number, number], model: GrayModel): number {
  const y = clamp01(xyz[1] / PCS_ILLUMINANT[1]);
  return removeDotGain(1 - y ** (1 / model.gamma), model.dotGain);
}

/** Sampled kTRC curve: gray ink in, relative luminance out. */
function grayCurveTag(model: GrayModel): number[] {
  const entries = 256;
  const bytes: number[] = [...iccSig('curv'), 0, 0, 0, 0, ...iccU32be(entries)];
  for (let i = 0; i < entries; i++) {
    const ink = applyDotGain(i / (entries - 1), model.dotGain);
    bytes.push(...u16be((1 - ink) ** model.gamma));
  }
  return pad4(bytes);
}

// --- Authored profile builders ----------------------------------------

function headerFor(
  options: AuthoredProfileOptions,
  deviceClass: string,
  colourSpace: string,
  pcs: string,
) {
  return {
    version: (options.lutType === 'mAB' ? [0x04, 0x30, 0, 0] : [0x02, 0x10, 0, 0]) as [
      number,
      number,
      number,
      number,
    ],
    deviceClass,
    colourSpace,
    pcs,
    platform: options.platform,
    intent: options.intent ?? 1,
  };
}

const descFor = (options: AuthoredProfileOptions, name: string): number[] =>
  options.lutType === 'mAB' ? iccMlucTag(name) : iccDescTag(name);
const cprtFor = (options: AuthoredProfileOptions): number[] =>
  options.lutType === 'mAB' ? iccMlucTag('Dockflow') : iccTextTag('Dockflow');

/**
 * Build an authored CMYK output profile. A2B0/A2B1/A2B2 and
 * B2A0/B2A1/B2A2 share one LUT each (intent differences come from
 * media-white adaptation at convert time, stated in the docs).
 */
export function buildCmykIccProfile(id: string, options: AuthoredProfileOptions = {}): Uint8Array {
  const def = cmykProfile(id);
  const dotGain = clamp(options.dotGain ?? def.dotGain, 0, 0.5);
  const inkColours: InkColours = {
    cyan: options.inkColours?.cyan ?? DEFAULT_INK_COLOURS.cyan,
    magenta: options.inkColours?.magenta ?? DEFAULT_INK_COLOURS.magenta,
    yellow: options.inkColours?.yellow ?? DEFAULT_INK_COLOURS.yellow,
    black: options.inkColours?.black ?? DEFAULT_INK_COLOURS.black,
  };
  const model: CmykModel = {
    dotGain,
    inkLimit: clamp(options.inkLimit ?? def.inkLimit, 1, 4),
    gcr: clamp(options.gcr ?? def.gcr, 0, 1),
    paperWhite: def.paperWhite,
    inkColours,
    separation: options.separation ?? 'gcr',
    ucr: clamp(options.ucr ?? 0.8, 0, 1),
    blackGeneration: clamp(options.blackGeneration ?? 0.5, 0, 1),
    uca: clamp(options.uca ?? 0, 0, 1),
    spotInkColour: options.spotInkColour ?? inkColours.black,
    spotDotGain: clamp(options.spotDotGain ?? dotGain, 0, 0.5),
  };
  const grid = Math.round(clamp(options.gridPoints ?? 9, 2, 17));
  const a2b = buildLutTag(
    options,
    'A2B',
    4,
    3,
    grid,
    (input) => labToPcs(cmykToLab(input, model)),
    false,
  );
  const b2a = buildLutTag(
    options,
    'B2A',
    3,
    4,
    2 * grid - 1,
    (input) => labToCmyk(pcsToLab(input), model),
    false,
  );
  const paperXyz: [number, number, number] = [
    PCS_ILLUMINANT[0] * model.paperWhite[0],
    PCS_ILLUMINANT[1] * model.paperWhite[1],
    PCS_ILLUMINANT[2] * model.paperWhite[2],
  ];
  const blackXyz = labToXyz(cmykToLab([0, 0, 0, 1], model));
  return assembleIccProfile(headerFor(options, 'prtr', 'CMYK', 'Lab '), [
    ['desc', descFor(options, def.name)],
    ['wtpt', iccXyzTag(paperXyz)],
    ['bkpt', iccXyzTag(blackXyz)],
    ['A2B0', a2b],
    ['A2B1', a2b],
    ['A2B2', a2b],
    ['B2A0', b2a],
    ['B2A1', b2a],
    ['B2A2', b2a],
    ['cprt', cprtFor(options)],
  ]);
}

/** Build an authored gray profile (kTRC plus A2B/B2A LUTs, XYZ PCS). */
export function buildGrayIccProfile(id: string, options: AuthoredProfileOptions = {}): Uint8Array {
  const def = grayProfile(id);
  const model: GrayModel = {
    gamma: clamp(options.gamma ?? def.gamma, 0.5, 3.5),
    dotGain: clamp(options.dotGain ?? def.dotGain, 0, 0.5),
  };
  const grid = Math.round(clamp(options.gridPoints ?? 33, 2, 33));
  const a2b = buildLutTag(
    options,
    'A2B',
    1,
    3,
    grid,
    (input) => xyzToPcs(grayToXyz(input[0] ?? 0, model)),
    true,
  );
  const b2aGrid = Math.round(clamp(grid, 9, 17));
  const b2a = buildLutTag(
    options,
    'B2A',
    3,
    1,
    b2aGrid,
    (input) => [xyzToGray(pcsToXyz(input), model)],
    true,
    // XYZ-encoded CLUT input is coarse near black and D50 white
    // sits at 0.5; a scaled power input curve spreads the grid
    // over perceptual lightness with white at the grid edge.
    0.45,
    2,
  );
  return assembleIccProfile(headerFor(options, 'mntr', 'GRAY', 'XYZ '), [
    ['desc', descFor(options, def.name)],
    ['wtpt', iccXyzTag(PCS_ILLUMINANT)],
    ['bkpt', iccXyzTag([0, 0, 0])],
    ['kTRC', grayCurveTag(model)],
    ['A2B0', a2b],
    ['A2B1', a2b],
    ['A2B2', a2b],
    ['B2A0', b2a],
    ['B2A1', b2a],
    ['B2A2', b2a],
    ['cprt', cprtFor(options)],
  ]);
}

/**
 * Build an authored custom RGB matrix profile. Primaries xy, white
 * xy and gamma are configurable; degenerate geometry (a primary or
 * white outside the chromaticity triangle, or a singular matrix)
 * refuses by name instead of writing a broken profile. The matrix
 * columns are Bradford-adapted to the D50 PCS like the working
 * spaces, and conversion reads them back from the tags.
 */
export function buildCustomRgbIccProfile(options: AuthoredProfileOptions = {}): Uint8Array {
  const primaries = options.primaries ?? CUSTOM_RGB_PROFILE.primaries;
  const white = options.white ?? CUSTOM_RGB_PROFILE.white;
  const gamma = clamp(options.gamma ?? CUSTOM_RGB_PROFILE.gamma, 0.5, 3.5);
  const validXy = ([x, y]: [number, number]) =>
    Number.isFinite(x) && Number.isFinite(y) && x > 0 && y > 0.01 && x + y <= 1;
  if (!primaries.every(validXy) || !validXy(white))
    throw new Error(
      'Custom RGB profile refused: every primary and the white point need chromaticity ' +
        'x>0, y>0.01 and x+y<=1.',
    );
  const matrix = spaceMatrix({ primaries, white });
  const det =
    (matrix[0][0] ?? 0) *
      ((matrix[1][1] ?? 0) * (matrix[2][2] ?? 0) - (matrix[1][2] ?? 0) * (matrix[2][1] ?? 0)) -
    (matrix[0][1] ?? 0) *
      ((matrix[1][0] ?? 0) * (matrix[2][2] ?? 0) - (matrix[1][2] ?? 0) * (matrix[2][0] ?? 0)) +
    (matrix[0][2] ?? 0) *
      ((matrix[1][0] ?? 0) * (matrix[2][1] ?? 0) - (matrix[1][1] ?? 0) * (matrix[2][0] ?? 0));
  if (!Number.isFinite(det) || Math.abs(det) < 1e-6)
    throw new Error(
      'Custom RGB profile refused: those primaries and white point give a singular matrix.',
    );
  const col = (j: number): [number, number, number] => [
    matrix[0][j] ?? 0,
    matrix[1][j] ?? 0,
    matrix[2][j] ?? 0,
  ];
  const trc = iccCurveTag(gamma);
  return assembleIccProfile(
    {
      version: [0x02, 0x10, 0, 0],
      deviceClass: 'mntr',
      colourSpace: 'RGB ',
      pcs: 'XYZ ',
      platform: options.platform,
      intent: options.intent ?? 1,
    },
    [
      ['desc', iccDescTag(CUSTOM_RGB_PROFILE.name)],
      ['wtpt', iccXyzTag(PCS_ILLUMINANT)],
      ['rXYZ', iccXyzTag(col(0))],
      ['gXYZ', iccXyzTag(col(1))],
      ['bXYZ', iccXyzTag(col(2))],
      ['rTRC', trc],
      ['gTRC', trc],
      ['bTRC', trc],
      ['cprt', iccTextTag('Dockflow')],
    ],
  );
}

/** Display name of an authored profile id. */
export function authoredProfileName(id: string): string {
  if (id === CUSTOM_RGB_PROFILE.id) return CUSTOM_RGB_PROFILE.name;
  if (CMYK_PROFILES.some((p) => p.id === id)) return cmykProfile(id).name;
  if (GRAY_PROFILES.some((p) => p.id === id)) return grayProfile(id).name;
  return workingSpace(id).name;
}

/** Build any authored profile (RGB matrix, CMYK LUT or gray LUT). */
export function buildAuthoredIccProfile(
  id: AuthoredProfileId,
  options: AuthoredProfileOptions = {},
): Uint8Array {
  if (id === CUSTOM_RGB_PROFILE.id) return buildCustomRgbIccProfile(options);
  if (CMYK_PROFILES.some((p) => p.id === id)) return buildCmykIccProfile(id, options);
  if (GRAY_PROFILES.some((p) => p.id === id)) return buildGrayIccProfile(id, options);
  return buildIccProfile(id, options);
}

// --- LUT parsing + applying -------------------------------------------

export interface ParsedIccLut {
  tag: string;
  type: 'mft1' | 'mft2' | 'mAB' | 'mBA';
  inputChannels: number;
  outputChannels: number;
  gridPoints: number[];
}

const readU16 = (b: Uint8Array, at: number) => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const readU32 = (b: Uint8Array, at: number) =>
  (((b[at] ?? 0) << 24) | ((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0)) >>>
  0;
const readS15 = (b: Uint8Array, at: number) => {
  const v = readU32(b, at);
  return (v > 0x7fffffff ? v - 0x100000000 : v) / 65536;
};
const readSig = (b: Uint8Array, at: number) =>
  String.fromCharCode(b[at] ?? 0, b[at + 1] ?? 0, b[at + 2] ?? 0, b[at + 3] ?? 0);

interface LutStructure extends ParsedIccLut {
  apply: (input: number[]) => number[];
}

function interpolateTable(table: number[], v: number): number {
  if (table.length === 0) return v;
  if (table.length === 1) return table[0] ?? v;
  const at = clamp01(v) * (table.length - 1);
  const lo = Math.floor(at);
  const hi = Math.min(table.length - 1, lo + 1);
  return (table[lo] ?? 0) + ((table[hi] ?? 0) - (table[lo] ?? 0)) * (at - lo);
}

/** Multilinear CLUT interpolation; first channel varies slowest. */
function applyClut(
  clut: number[],
  gridPoints: number[],
  outputChannels: number,
  input: number[],
): number[] {
  const corners = 2 ** gridPoints.length;
  const out = new Array(outputChannels).fill(0);
  for (let corner = 0; corner < corners; corner++) {
    let weight = 1;
    let index = 0;
    for (let ch = 0; ch < gridPoints.length; ch++) {
      const grid = gridPoints[ch] ?? 2;
      const at = clamp01(input[ch] ?? 0) * (grid - 1);
      const lo = Math.min(grid - 2, Math.floor(at));
      const frac = at - lo;
      const high = (corner >> (gridPoints.length - 1 - ch)) & 1;
      weight *= high ? frac : 1 - frac;
      index = index * grid + lo + high;
    }
    if (weight === 0) continue;
    for (let ch = 0; ch < outputChannels; ch++)
      out[ch] += weight * (clut[index * outputChannels + ch] ?? 0);
  }
  return out;
}

/** One curv/para curve at `offset`; returns its apply + byte length. */
function parseCurve(
  data: Uint8Array,
  offset: number,
): { apply: (v: number) => number; length: number } | null {
  const type = readSig(data, offset).trim();
  if (type === 'curv') {
    if (offset + 12 > data.length) return null;
    const count = readU32(data, offset + 8);
    if (count === 0) return { apply: (v) => v, length: 12 };
    if (count === 1) {
      if (offset + 14 > data.length) return null;
      const gamma = readU16(data, offset + 12) / 256;
      return { apply: (v) => clamp01(v) ** gamma, length: 14 };
    }
    if (count > 65536 || offset + 12 + count * 2 > data.length) return null;
    const table = Array.from(
      { length: count },
      (_, i) => readU16(data, offset + 12 + i * 2) / 65535,
    );
    return { apply: (v) => interpolateTable(table, v), length: 12 + count * 2 };
  }
  if (type === 'para') {
    if (offset + 12 > data.length) return null;
    const kind = readU16(data, offset + 8);
    const params = [0, 1, 2, 3, 4, 5, 6].map((i) => readS15(data, offset + 12 + i * 4));
    const [g, a, b, c, d, e, f] = params as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const apply = (v: number): number => {
      const x = clamp01(v);
      switch (kind) {
        case 0:
          return x ** g;
        case 1:
          return x >= -b / a ? (a * x + b) ** g : 0;
        case 2:
          return x >= -b / a ? (a * x + b) ** g + c : c;
        case 3:
          return x >= d ? (a * x + b) ** g : c * x;
        case 4:
          return x >= d ? (a * x + b) ** g + e : c * x + f;
        default:
          return x;
      }
    };
    return { apply, length: 12 + [1, 3, 4, 5, 7][kind]! * 4 };
  }
  return null;
}

function parseCurves(
  data: Uint8Array,
  offset: number,
  channels: number,
): ((v: number) => number)[] | null {
  if (offset === 0) return Array.from({ length: channels }, () => (v: number) => v);
  const curves: ((v: number) => number)[] = [];
  let at = offset;
  for (let ch = 0; ch < channels; ch++) {
    const curve = parseCurve(data, at);
    if (!curve) return null;
    curves.push(curve.apply);
    at += Math.ceil(curve.length / 4) * 4;
  }
  return curves;
}

function parseLutStructure(bytes: Uint8Array, tag: string): LutStructure | null {
  const data = iccTagData(bytes, tag);
  if (!data || data.length < 32) return null;
  const type = readSig(data, 0).trim();
  if (type === 'mft1' || type === 'mft2') {
    const inputChannels = data[8] ?? 0;
    const outputChannels = data[9] ?? 0;
    const grid = data[10] ?? 0;
    if (!inputChannels || !outputChannels || grid < 2 || inputChannels > 8) return null;
    const matrix = Array.from({ length: 9 }, (_, i) => readS15(data, 12 + i * 4));
    const wide = type === 'mft2';
    const headerSize = wide ? 52 : 48;
    const inputEntries = wide ? readU16(data, 48) : 256;
    const outputEntries = wide ? readU16(data, 50) : 256;
    const entryBytes = wide ? 2 : 1;
    const readEntry = (at: number) => (wide ? readU16(data, at) / 65535 : (data[at] ?? 0) / 255);
    const clutCount = grid ** inputChannels * outputChannels;
    const needed =
      headerSize +
      (inputChannels * inputEntries + clutCount + outputChannels * outputEntries) * entryBytes;
    if (data.length < needed) return null;
    let at = headerSize;
    const inputTables: number[][] = [];
    for (let ch = 0; ch < inputChannels; ch++) {
      inputTables.push(
        Array.from({ length: inputEntries }, (_, i) => readEntry(at + i * entryBytes)),
      );
      at += inputEntries * entryBytes;
    }
    const clut = Array.from({ length: clutCount }, (_, i) => readEntry(at + i * entryBytes));
    at += clutCount * entryBytes;
    const outputTables: number[][] = [];
    for (let ch = 0; ch < outputChannels; ch++) {
      outputTables.push(
        Array.from({ length: outputEntries }, (_, i) => readEntry(at + i * entryBytes)),
      );
      at += outputEntries * entryBytes;
    }
    const gridPoints = Array.from({ length: inputChannels }, () => grid);
    return {
      tag,
      type,
      inputChannels,
      outputChannels,
      gridPoints,
      apply: (input) => {
        let values = input.map((v) => clamp01(v));
        if (values.length === 3)
          values = [0, 1, 2].map(
            (row) =>
              (matrix[row * 3] ?? 0) * (values[0] ?? 0) +
              (matrix[row * 3 + 1] ?? 0) * (values[1] ?? 0) +
              (matrix[row * 3 + 2] ?? 0) * (values[2] ?? 0),
          );
        values = values.map((v, ch) => interpolateTable(inputTables[ch] ?? [], v));
        values = applyClut(clut, gridPoints, outputChannels, values);
        return values.map((v, ch) => interpolateTable(outputTables[ch] ?? [], clamp01(v)));
      },
    };
  }
  if (type === 'mAB' || type === 'mBA') {
    const inputChannels = data[8] ?? 0;
    const outputChannels = data[9] ?? 0;
    if (!inputChannels || !outputChannels || inputChannels > 8) return null;
    const bOffset = readU32(data, 12);
    const matrixOffset = readU32(data, 16);
    const mOffset = readU32(data, 20);
    const clutOffset = readU32(data, 24);
    const aOffset = readU32(data, 28);
    if (!clutOffset || clutOffset + 20 > data.length) return null;
    const gridPoints = Array.from({ length: inputChannels }, (_, i) => data[clutOffset + i] ?? 0);
    if (gridPoints.some((g) => g < 2)) return null;
    const precision = data[clutOffset + 16] ?? 0;
    if (precision !== 1 && precision !== 2) return null;
    const clutCount = gridPoints.reduce((n, g) => n * g, 1) * outputChannels;
    const clutStart = clutOffset + 20;
    if (clutStart + clutCount * precision > data.length) return null;
    const clut = Array.from({ length: clutCount }, (_, i) =>
      precision === 2 ? readU16(data, clutStart + i * 2) / 65535 : (data[clutStart + i] ?? 0) / 255,
    );
    const deviceChannels = type === 'mAB' ? inputChannels : outputChannels;
    const pcsChannels = type === 'mAB' ? outputChannels : inputChannels;
    const aCurves = parseCurves(data, aOffset, deviceChannels);
    const bCurves = parseCurves(data, bOffset, pcsChannels);
    const mCurves = parseCurves(data, mOffset, 3);
    if (!aCurves || !bCurves || !mCurves) return null;
    const matrix =
      matrixOffset === 0
        ? null
        : Array.from({ length: 12 }, (_, i) => readS15(data, matrixOffset + i * 4));
    // ICC stores the 3x3 matrix first, then the three offsets.
    const applyMatrix = (values: number[]): number[] =>
      matrix
        ? [0, 1, 2].map(
            (row) =>
              (matrix[row * 3] ?? 0) * (values[0] ?? 0) +
              (matrix[row * 3 + 1] ?? 0) * (values[1] ?? 0) +
              (matrix[row * 3 + 2] ?? 0) * (values[2] ?? 0) +
              (matrix[9 + row] ?? 0),
          )
        : values;
    const throughClut = (values: number[]) =>
      applyClut(clut, gridPoints, outputChannels, values.map(clamp01));
    return {
      tag,
      type,
      inputChannels,
      outputChannels,
      gridPoints,
      apply: (input) => {
        if (type === 'mAB') {
          // A curves -> CLUT -> M curves -> matrix -> B curves.
          let values = input.map((v, ch) => (aCurves[ch] ?? ((x: number) => x))(clamp01(v)));
          values = throughClut(values);
          if (matrix)
            values = applyMatrix(values.map((v, ch) => (mCurves[ch] ?? ((x: number) => x))(v)));
          return values.map((v, ch) => (bCurves[ch] ?? ((x: number) => x))(v));
        }
        // B curves -> matrix -> M curves -> CLUT -> A curves.
        let values = input.map((v, ch) => (bCurves[ch] ?? ((x: number) => x))(clamp01(v)));
        if (matrix)
          values = applyMatrix(values).map((v, ch) => (mCurves[ch] ?? ((x: number) => x))(v));
        values = throughClut(values);
        return values.map((v, ch) => (aCurves[ch] ?? ((x: number) => x))(v));
      },
    };
  }
  return null;
}

/** Structural summary of a LUT tag, or null when absent/malformed. */
export function parseIccLut(bytes: Uint8Array, tag: string): ParsedIccLut | null {
  const structure = parseLutStructure(bytes, tag);
  if (!structure) return null;
  const { apply: _apply, ...summary } = structure;
  return summary;
}

/**
 * Apply a LUT tag to normalised (0..1) channel values. Throws a
 * named refusal when the tag is missing or malformed.
 */
export function applyIccLut(bytes: Uint8Array, tag: string, input: number[]): number[] {
  const structure = parseLutStructure(bytes, tag);
  if (!structure)
    throw new Error(
      `ICC LUT conversion refused: profile carries no parseable ${tag} LUT tag (mft1/mft2/mAB/mBA).`,
    );
  if (input.length !== structure.inputChannels)
    throw new Error(
      `ICC LUT conversion refused: ${tag} expects ${structure.inputChannels} channels, got ${input.length}.`,
    );
  return structure.apply(input);
}

// --- Recognition + conversion ------------------------------------------

export interface RecognisedIccProfile {
  kind: 'rgb' | 'cmyk' | 'gray';
  id: AuthoredProfileId;
  name: string;
}

/**
 * The authored profile these bytes are, when Dockflow authored
 * them: catalogue name, matching colour-space signature, and (for
 * CMYK/gray) a parseable A2B0 LUT with the right channel count.
 */
export function recognisedIccProfile(bytes: Uint8Array): RecognisedIccProfile | null {
  const parsed = parseIccProfile(bytes);
  if (!parsed?.name) return null;
  const rgb = WORKING_SPACES.find((s) => s.name === parsed.name);
  if (rgb && parsed.colourSpace === 'RGB') return { kind: 'rgb', id: rgb.id, name: rgb.name };
  if (
    parsed.name === CUSTOM_RGB_PROFILE.name &&
    parsed.colourSpace === 'RGB' &&
    parsed.primaries.rXYZ &&
    parsed.primaries.gXYZ &&
    parsed.primaries.bXYZ &&
    parsed.gamma
  )
    return { kind: 'rgb', id: CUSTOM_RGB_PROFILE.id, name: CUSTOM_RGB_PROFILE.name };
  const cmyk = CMYK_PROFILES.find((p) => p.name === parsed.name);
  if (cmyk && parsed.colourSpace === 'CMYK') {
    const lut = parseIccLut(bytes, 'A2B0');
    if (lut?.inputChannels === 4 && lut.outputChannels === 3)
      return { kind: 'cmyk', id: cmyk.id, name: cmyk.name };
    return null;
  }
  const gray = GRAY_PROFILES.find((p) => p.name === parsed.name);
  if (gray && parsed.colourSpace === 'GRAY') {
    const lut = parseIccLut(bytes, 'A2B0');
    if (lut?.inputChannels === 1 && lut.outputChannels === 3)
      return { kind: 'gray', id: gray.id, name: gray.name };
    return null;
  }
  return null;
}

const intentTag = (intent: RenderingIntent, direction: 'A2B' | 'B2A'): string =>
  `${direction}${intent === 'perceptual' ? 0 : intent === 'saturation' ? 2 : 1}`;

function refuseUnknown(bytes: Uint8Array): never {
  const name = parseIccProfile(bytes)?.name ?? 'unnamed profile';
  throw new Error(
    `ICC conversion refused: embedded profile "${name}" is not a Dockflow-authored profile, ` +
      'so its colour behaviour is unknown. Use embedded, assign or discard instead.',
  );
}

/** Matrix columns + gamma read from a custom RGB profile's own tags. */
function customRgbTags(bytes: Uint8Array): {
  matrix: [[number, number, number], [number, number, number], [number, number, number]];
  gamma: number;
} {
  const parsed = parseIccProfile(bytes);
  const r = parsed?.primaries.rXYZ;
  const g = parsed?.primaries.gXYZ;
  const b = parsed?.primaries.bXYZ;
  if (!r || !g || !b || !parsed?.gamma)
    throw new Error(
      'ICC conversion refused: custom RGB profile carries no readable rXYZ/gXYZ/bXYZ/TRC tags.',
    );
  return {
    matrix: [
      [r[0], g[0], b[0]],
      [r[1], g[1], b[1]],
      [r[2], g[2], b[2]],
    ],
    gamma: parsed.gamma,
  };
}

function customRgbToXyz(
  bytes: Uint8Array,
  rgb: [number, number, number],
): [number, number, number] {
  const { matrix, gamma } = customRgbTags(bytes);
  const linear = rgb.map((v) => clamp01(v / 255) ** gamma);
  return matrix.map(
    (row) =>
      (row[0] ?? 0) * (linear[0] ?? 0) +
      (row[1] ?? 0) * (linear[1] ?? 0) +
      (row[2] ?? 0) * (linear[2] ?? 0),
  ) as [number, number, number];
}

function xyzToCustomRgb(
  bytes: Uint8Array,
  xyz: [number, number, number],
): [number, number, number] {
  const { matrix, gamma } = customRgbTags(bytes);
  const inverse = invertColourMatrix(matrix);
  const linear = inverse.map(
    (row) => (row[0] ?? 0) * xyz[0] + (row[1] ?? 0) * xyz[1] + (row[2] ?? 0) * xyz[2],
  );
  return linear.map((v) =>
    Math.round(clamp01(Math.sign(v) * Math.abs(v) ** (1 / gamma)) * 255),
  ) as [number, number, number];
}

/**
 * Convert channel values (0..255; CMYK/gray ink amounts, gray
 * 0 = paper white) from a recognised authored profile into a
 * working RGB space, through the profile's A2B LUT and the PCS.
 * Relative/perceptual/saturation adapt the media white to D50;
 * absolute keeps the paper white. Unknown profiles refuse by name.
 */
export function convertChannelsFromProfile(
  bytes: Uint8Array,
  channels: number[],
  toSpaceId: string,
  intent: RenderingIntent = 'relative',
): [number, number, number] {
  const recognised = recognisedIccProfile(bytes);
  if (!recognised) refuseUnknown(bytes);
  if (recognised.kind === 'rgb' && recognised.id === CUSTOM_RGB_PROFILE.id) {
    const xyz = customRgbToXyz(bytes, [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0]);
    return xyzToRgb(xyz, toSpaceId);
  }
  if (recognised.kind === 'rgb')
    return convertRgb(
      [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0],
      recognised.id,
      toSpaceId,
      intent,
    );
  const pcs = applyIccLut(
    bytes,
    intentTag(intent, 'A2B'),
    channels.map((v) => clamp01(v / 255)),
  );
  let xyz = recognised.kind === 'cmyk' ? labToXyz(pcsToLab(pcs)) : pcsToXyz(pcs);
  if (intent !== 'absolute') {
    const white = parseIccProfile(bytes)?.whitePoint;
    if (white && white.every((v) => v > 0))
      xyz = [
        (xyz[0] * PCS_ILLUMINANT[0]) / white[0],
        (xyz[1] * PCS_ILLUMINANT[1]) / white[1],
        (xyz[2] * PCS_ILLUMINANT[2]) / white[2],
      ];
  }
  return xyzToRgb(xyz, toSpaceId);
}

/**
 * Convert working-space RGB into channel values (0..255) of a
 * recognised authored profile, through the PCS and its B2A LUT
 * (CMYK separation / gray ink). Unknown profiles refuse by name.
 */
export function convertRgbToProfileChannels(
  bytes: Uint8Array,
  rgb: [number, number, number],
  fromSpaceId: string,
  intent: RenderingIntent = 'relative',
): number[] {
  const recognised = recognisedIccProfile(bytes);
  if (!recognised) refuseUnknown(bytes);
  if (recognised.kind === 'rgb' && recognised.id === CUSTOM_RGB_PROFILE.id)
    return [...xyzToCustomRgb(bytes, rgbToXyz(rgb, fromSpaceId))];
  if (recognised.kind === 'rgb') return [...convertRgb(rgb, fromSpaceId, recognised.id, intent)];
  let xyz = rgbToXyz(rgb, fromSpaceId);
  if (intent !== 'absolute') {
    const white = parseIccProfile(bytes)?.whitePoint;
    if (white && white.every((v) => v > 0))
      xyz = [
        (xyz[0] * white[0]) / PCS_ILLUMINANT[0],
        (xyz[1] * white[1]) / PCS_ILLUMINANT[1],
        (xyz[2] * white[2]) / PCS_ILLUMINANT[2],
      ];
  }
  const pcs = recognised.kind === 'cmyk' ? labToPcs(xyzToLab(xyz)) : xyzToPcs(xyz);
  return applyIccLut(bytes, intentTag(intent, 'B2A'), pcs).map((v) => Math.round(clamp01(v) * 255));
}

/**
 * Channel values recovered from the document RGB backing store:
 * gray ink is 255 − value; CMYK separation is recovered with full
 * grey-component replacement (the backing store keeps the naive
 * ink-over-paper rendering, so the original K separation is not
 * stored — conversion of a CMYK document is exact for its RGB
 * rendering, approximate for its original separation).
 */
export function recoverChannelsFromRgb(
  kind: 'cmyk' | 'gray',
  rgb: [number, number, number],
): number[] {
  if (kind === 'gray') return [255 - (rgb[0] ?? 0)];
  const [rn, gn, bn] = rgb.map((v) => clamp01(v / 255));
  const k = 1 - Math.max(rn ?? 0, gn ?? 0, bn ?? 0);
  const denom = 1 - k || 1;
  return [
    ((1 - (rn ?? 0) - k) / denom) * 255,
    ((1 - (gn ?? 0) - k) / denom) * 255,
    ((1 - (bn ?? 0) - k) / denom) * 255,
    k * 255,
  ];
}
