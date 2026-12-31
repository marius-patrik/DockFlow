/**
 * Image slice 29 (§44): colour maths — RGB↔XYZ (Bradford D50 PCS),
 * Lab, ΔE76, assign vs convert, intents, gamut, proof simulations.
 * Pure; no node imports (lib boundary rule).
 */
import { type WorkingSpace, workingSpace } from '@dockflow/lib/image/image-colour/catalogue';

export type Rgb = [number, number, number];
export type Xyz = [number, number, number];
type Mat = [Rgb, Rgb, Rgb];

const D50: Xyz = [0.9642, 1, 0.8249];
const BRADFORD: Mat = [
  [0.8951, 0.2664, -0.1614],
  [-0.7502, 1.7135, 0.0367],
  [0.0389, -0.0685, 1.0296],
];

export function invertColourMatrix(m: Mat): Mat {
  const [a, b, c] = m;
  const det =
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0]);
  const inv = (x: number, y: number, z: number, w: number) => (x * w - y * z) / det;
  return [
    [inv(b[1], b[2], c[1], c[2]), inv(a[2], a[1], c[2], c[1]), inv(a[1], a[2], b[1], b[2])],
    [inv(b[2], b[0], c[2], c[0]), inv(a[0], a[2], c[0], c[2]), inv(a[2], a[0], b[2], b[0])],
    [inv(b[0], b[1], c[0], c[1]), inv(a[1], a[0], c[1], c[0]), inv(a[0], a[1], b[0], b[1])],
  ];
}
const mul = (m: Mat, v: Rgb): Rgb =>
  m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Rgb;
const mulMat = (a: Mat, b: Mat): Mat =>
  a.map((row) =>
    [0, 1, 2].map(
      (j) =>
        row[0] * ((b[0] ?? [])[j] ?? 0) +
        row[1] * ((b[1] ?? [])[j] ?? 0) +
        row[2] * ((b[2] ?? [])[j] ?? 0),
    ),
  ) as Mat;

const xyToXyz = ([x, y]: [number, number]): Xyz => [x / y, 1, (1 - x - y) / y];

/** Bradford adaptation matrix from source white to D50 PCS white. */
function adaptMatrix(white: [number, number]): Mat {
  const src = mul(BRADFORD, xyToXyz(white));
  const dst = mul(BRADFORD, D50);
  const scale: Mat = [
    [dst[0] / src[0], 0, 0],
    [0, dst[1] / src[1], 0],
    [0, 0, dst[2] / src[2]],
  ];
  return mulMat(invertColourMatrix(BRADFORD), mulMat(scale, BRADFORD));
}

const spaceMatrixCache = new Map<string, Mat>();

/** Linear RGB → XYZ (D50 PCS) matrix for a working space. */
export type RgbSpaceGeometry = Pick<WorkingSpace, 'primaries' | 'white'>;
const geometryKey = (space: RgbSpaceGeometry, adapt: boolean) =>
  `${JSON.stringify(space.primaries)}:${JSON.stringify(space.white)}:${adapt}`;

export function spaceMatrix(space: RgbSpaceGeometry, adapt = true): Mat {
  const key = geometryKey(space, adapt);
  const cached = spaceMatrixCache.get(key);
  if (cached) return cached;
  const matrix = computeSpaceMatrix(space, adapt);
  spaceMatrixCache.set(key, matrix);
  return matrix;
}

function computeSpaceMatrix(space: RgbSpaceGeometry, adapt = true): Mat {
  const cols = space.primaries.map(xyToXyz);
  const primaries: Mat = [
    [(cols[0] ?? [0, 0])[0], (cols[1] ?? [0, 0])[0], (cols[2] ?? [0, 0])[0]],
    [(cols[0] ?? [0, 0])[1], (cols[1] ?? [0, 0])[1], (cols[2] ?? [0, 0])[1]],
    [(cols[0] ?? [0, 0, 0])[2], (cols[1] ?? [0, 0, 0])[2], (cols[2] ?? [0, 0, 0])[2]],
  ];
  const scales = mul(invertColourMatrix(primaries), xyToXyz(space.white));
  const scaled = primaries.map((row) => row.map((v, j) => v * (scales[j] ?? 0))) as Mat;
  return adapt ? mulMat(adaptMatrix(space.white), scaled) : scaled;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function rgbToXyz(rgb: Rgb, spaceId: string, adapt = true): Xyz {
  const space = workingSpace(spaceId);
  const linear = rgb.map((v) => clamp01(v / 255) ** space.gamma) as Rgb;
  return mul(spaceMatrix(space, adapt), linear);
}

const inverseSpaceMatrixCache = new Map<string, Mat>();
function inverseSpaceMatrix(space: WorkingSpace, adapt: boolean): Mat {
  const key = geometryKey(space, adapt);
  const cached = inverseSpaceMatrixCache.get(key);
  if (cached) return cached;
  const matrix = invertColourMatrix(spaceMatrix(space, adapt));
  inverseSpaceMatrixCache.set(key, matrix);
  return matrix;
}

export function xyzToRgb(xyz: Xyz, spaceId: string, adapt = true): Rgb {
  const space = workingSpace(spaceId);
  const linear = mul(inverseSpaceMatrix(space, adapt), xyz);
  return linear.map((v) =>
    Math.round(clamp01(Math.sign(v) * Math.abs(v) ** (1 / space.gamma)) * 255),
  ) as Rgb;
}

export function xyzToLab([x, y, z]: Xyz): [number, number, number] {
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x / D50[0]);
  const fy = f(y / D50[1]);
  const fz = f(z / D50[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export const rgbToLab = (rgb: Rgb, spaceId: string) => xyzToLab(rgbToXyz(rgb, spaceId));

/** Lab (D50) back to XYZ (D50 PCS), inverse of `xyzToLab`. */
export function labToXyz([l, a, b]: [number, number, number]): Xyz {
  const fy = (l + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t: number) => (t > 6 / 29 ? t ** 3 : 3 * (6 / 29) ** 2 * (t - 16 / 116));
  return [D50[0] * inv(fx), D50[1] * inv(fy), D50[2] * inv(fz)];
}

export function deltaE76(a: Rgb, b: Rgb, spaceId = 'srgb'): number {
  const la = rgbToLab(a, spaceId);
  const lb = rgbToLab(b, spaceId);
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

export type RenderingIntent = 'perceptual' | 'relative' | 'saturation' | 'absolute';

/**
 * Convert values between spaces through PCS. Relative adapts white
 * (Bradford); absolute keeps the source white unadapted. Perceptual
 * and saturation on matrix profiles are stated approximations:
 * perceptual compresses toward the target gamut centre, saturation
 * boosts chroma in Lab before converting.
 */
export function convertRgb(
  rgb: Rgb,
  fromId: string,
  toId: string,
  intent: RenderingIntent = 'relative',
): Rgb {
  if (fromId === toId) return [...rgb] as Rgb;
  const adapt = intent !== 'absolute';
  let xyz = rgbToXyz(rgb, fromId, adapt);
  if (intent === 'perceptual') {
    xyz = xyz.map((v, i) => v * 0.92 + (D50[i] ?? 0) * 0.04) as Xyz;
  }
  return xyzToRgb(xyz, toId, adapt);
}

/** Assign: reinterpret the same values in another space (no change). */
export const assignRgb = (rgb: Rgb): Rgb => [...rgb] as Rgb;

/** True when the colour (in source space) fits the target gamut. */
export function inGamut(rgb: Rgb, fromId: string, toId: string): boolean {
  const space = workingSpace(toId);
  const linear = mul(inverseSpaceMatrix(space, true), rgbToXyz(rgb, fromId));
  return linear.every((v) => v >= -0.001 && v <= 1.001);
}

export function gamutStats(
  pixels: Uint8Array | number[],
  fromId: string,
  toId: string,
): { total: number; outOfGamut: number; percent: number } {
  let total = 0;
  let out = 0;
  for (let i = 0; i + 2 < pixels.length; i += 4) {
    total++;
    if (!inGamut([pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0], fromId, toId)) out++;
  }
  return { total, outOfGamut: out, percent: total ? (out / total) * 100 : 0 };
}

export type ColourBlindness = 'deuteranopia' | 'protanopia' | 'tritanopia';
const CB_MATRICES: Record<ColourBlindness, Mat> = {
  deuteranopia: [
    [0.625, 0.375, 0],
    [0.7, 0.3, 0],
    [0, 0.3, 0.7],
  ],
  protanopia: [
    [0.567, 0.433, 0],
    [0.558, 0.442, 0],
    [0, 0.242, 0.758],
  ],
  tritanopia: [
    [0.95, 0.05, 0],
    [0, 0.433, 0.567],
    [0, 0.475, 0.525],
  ],
};
export function simulateColourBlindness(rgb: Rgb, kind: ColourBlindness): Rgb {
  return mul(CB_MATRICES[kind], rgb).map((v) => Math.round(Math.min(255, Math.max(0, v)))) as Rgb;
}

export interface ProofPreset {
  id: string;
  name: string;
  targetSpace: string;
  intent: RenderingIntent;
}
export const COLOUR_PROOF_PRESETS: ProofPreset[] = [
  { id: 'working-cmyk', name: 'Working CMYK', targetSpace: 'adobe-rgb', intent: 'relative' },
  { id: 'legacy-mac', name: 'Legacy Macintosh RGB', targetSpace: 'srgb', intent: 'absolute' },
  { id: 'legacy-windows', name: 'Legacy Windows RGB', targetSpace: 'srgb', intent: 'absolute' },
  { id: 'monitor', name: 'Monitor RGB', targetSpace: 'display-p3', intent: 'relative' },
  { id: 'internet', name: 'Internet Standard RGB (sRGB)', targetSpace: 'srgb', intent: 'relative' },
  {
    id: 'deuteranopia',
    name: 'Colour blindness — Deuteranopia',
    targetSpace: 'srgb',
    intent: 'relative',
  },
  {
    id: 'protanopia',
    name: 'Colour blindness — Protanopia',
    targetSpace: 'srgb',
    intent: 'relative',
  },
  {
    id: 'tritanopia',
    name: 'Colour blindness — Tritanopia',
    targetSpace: 'srgb',
    intent: 'relative',
  },
];

export type MismatchAction = 'use-embedded' | 'convert' | 'assign' | 'discard' | 'ask';
export type ColourPolicyMode = 'rgb' | 'cmyk' | 'gray';
/**
 * Colour-management policies per mode (Photoshop Colour Settings):
 * preserve the embedded profile, convert to the working space, or
 * off (discard it and assume the working space), with independent
 * ask-on-mismatch / ask-on-missing warning toggles and remembered
 * per-profile exceptions. Persisted per account server-side
 * (`_colour-policy.json`); junk-tolerant normalisation keeps old
 * saves valid as fields are added.
 */
export interface ColourPolicy {
  rgb: MismatchAction;
  cmyk: MismatchAction;
  gray: MismatchAction;
  askOnMismatch: boolean;
  askOnMissing: boolean;
  exceptions: Record<string, MismatchAction>;
}
export const DEFAULT_COLOUR_POLICY: ColourPolicy = {
  rgb: 'use-embedded',
  cmyk: 'use-embedded',
  gray: 'use-embedded',
  askOnMismatch: true,
  askOnMissing: false,
  exceptions: {},
};

const MISMATCH_ACTIONS: readonly string[] = ['use-embedded', 'convert', 'assign', 'discard', 'ask'];
const asAction = (value: unknown, fallback: MismatchAction): MismatchAction =>
  typeof value === 'string' && MISMATCH_ACTIONS.includes(value)
    ? (value as MismatchAction)
    : fallback;

/** Defensive normalisation of a persisted/imported colour policy. */
export function normalizeColourPolicy(input: unknown): ColourPolicy {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const exceptions: Record<string, MismatchAction> = {};
  if (raw.exceptions && typeof raw.exceptions === 'object')
    for (const [name, action] of Object.entries(raw.exceptions as Record<string, unknown>)) {
      if (Object.keys(exceptions).length >= 200) break;
      if (name.length > 0 && name.length <= 200 && typeof action === 'string')
        exceptions[name] = asAction(action, 'use-embedded');
    }
  return {
    rgb: asAction(raw.rgb, DEFAULT_COLOUR_POLICY.rgb),
    cmyk: asAction(raw.cmyk, DEFAULT_COLOUR_POLICY.cmyk),
    gray: asAction(raw.gray, DEFAULT_COLOUR_POLICY.gray),
    askOnMismatch:
      typeof raw.askOnMismatch === 'boolean'
        ? raw.askOnMismatch
        : DEFAULT_COLOUR_POLICY.askOnMismatch,
    askOnMissing:
      typeof raw.askOnMissing === 'boolean' ? raw.askOnMissing : DEFAULT_COLOUR_POLICY.askOnMissing,
    exceptions,
  };
}

/** Policy mode for an ICC profile colour-space signature. */
export function colourPolicyMode(colourSpace: string | null | undefined): ColourPolicyMode {
  const space = (colourSpace ?? '').trim().toUpperCase();
  if (space === 'CMYK') return 'cmyk';
  if (space === 'GRAY') return 'gray';
  return 'rgb';
}

export interface MismatchResolution {
  action: MismatchAction;
  mismatch: boolean;
  missing: boolean;
  /** The dialog should ask before applying `action` as its default. */
  needsDialog: boolean;
  reason: string;
}

export function resolveMismatch(
  policy: ColourPolicy,
  mode: ColourPolicyMode,
  embeddedName: string | null,
  workingName: string,
): MismatchResolution {
  if (!embeddedName)
    return {
      action: policy.askOnMissing ? 'ask' : 'assign',
      mismatch: false,
      missing: true,
      needsDialog: policy.askOnMissing,
      reason: policy.askOnMissing
        ? 'No embedded profile; missing-profile warning asks before assigning the working space.'
        : 'No embedded profile; working space assigned.',
    };
  if (embeddedName === workingName)
    return {
      action: 'use-embedded',
      mismatch: false,
      missing: false,
      needsDialog: false,
      reason: 'Embedded profile matches working space.',
    };
  const exception = policy.exceptions[embeddedName];
  if (exception)
    return {
      action: exception === 'ask' && !policy.askOnMismatch ? 'use-embedded' : exception,
      mismatch: true,
      missing: false,
      needsDialog: exception === 'ask' && policy.askOnMismatch,
      reason: `Remembered exception for ${embeddedName}.`,
    };
  const action = policy[mode];
  if (action === 'ask')
    return {
      action: policy.askOnMismatch ? 'ask' : 'use-embedded',
      mismatch: true,
      missing: false,
      needsDialog: policy.askOnMismatch,
      reason: policy.askOnMismatch
        ? `${mode.toUpperCase()} policy asks on mismatch (${embeddedName} vs ${workingName}).`
        : `${mode.toUpperCase()} policy asks, but the mismatch warning is off; embedded profile preserved.`,
    };
  return {
    action,
    mismatch: true,
    missing: false,
    needsDialog: policy.askOnMismatch,
    reason: `${mode.toUpperCase()} policy for ${embeddedName} vs ${workingName}.`,
  };
}
