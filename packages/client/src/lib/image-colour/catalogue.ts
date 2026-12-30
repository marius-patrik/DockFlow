/**
 * Image slice 29 (§44): colour-management catalogue + working spaces
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type ColourStatus = 'handled' | 'partial';
export interface ColourCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: ColourStatus;
  procedure: string;
}

export const COLOUR_CASES: ColourCase[] = [
  {
    id: 'icc-build',
    group: 'Profiles',
    title: 'Binary ICC v2 matrix profile builder',
    detail:
      '128-byte header, tag table, desc/wtpt/rXYZ/gXYZ/bXYZ/rTRC/gTRC/bTRC/cprt for sRGB, Adobe RGB, ProPhoto, Display P3.',
    status: 'handled',
    procedure: 'image.exportWithProfile',
  },
  {
    id: 'icc-parse',
    group: 'Profiles',
    title: 'ICC profile parser',
    detail:
      'Header fields, tag directory, XYZ/curve/text decoding; LUT tags reported present, junk rejected.',
    status: 'handled',
    procedure: 'image.parseProfile',
  },
  {
    id: 'jpeg-app2',
    group: 'Containers',
    title: 'JPEG APP2 ICC_PROFILE embed/extract',
    detail: 'Chunked 1..n sequencing over 64k, other segments byte-identical, strip.',
    status: 'handled',
    procedure: 'image.exportWithProfile',
  },
  {
    id: 'png-iccp',
    group: 'Containers',
    title: 'PNG iCCP embed/extract',
    detail: 'zlib-deflated profile with CRC32, replace existing, strip.',
    status: 'handled',
    procedure: 'image.exportWithProfile',
  },
  {
    id: 'psd-1039',
    group: 'Containers',
    title: 'PSD/PSB image resource 1039 ICC embed/extract',
    detail:
      'Replace-or-insert resource block, other resources byte-identical, strip; honoured on open.',
    status: 'handled',
    procedure: 'image.exportWithProfile',
  },
  {
    id: 'tiff-34675',
    group: 'Containers',
    title: 'TIFF tag 34675 ICC embed/extract',
    detail: 'Classic and BigTIFF first IFD rebuilt at EOF so strip/tile offsets stay valid; strip.',
    status: 'handled',
    procedure: 'image.exportWithProfile',
  },
  {
    id: 'webp-iccp',
    group: 'Containers',
    title: 'WebP ICCP chunk embed/extract',
    detail: 'VP8X ICC flag set, VP8X synthesised for simple VP8/VP8L files, strip clears the flag.',
    status: 'handled',
    procedure: 'image.exportWithProfile',
  },
  {
    id: 'avif-colr',
    group: 'Containers',
    title: 'AVIF colr/prof ICC embed/extract',
    detail:
      'colr property associated to the primary item via ipma; iloc extents shift past the resized meta box; strip renumbers associations.',
    status: 'handled',
    procedure: 'image.exportWithProfile',
  },
  {
    id: 'heic-colr',
    group: 'Containers',
    title: 'HEIC/HEIF colr/prof ICC embed/extract',
    detail:
      'Same ISOBMFF colr property + ipma association as AVIF, on existing HEIC files; iloc extents shift past the resized meta box; strip renumbers associations. Encoding new HEIC refuses by name: the provisioned libheif carries no HEVC encoder and ffmpeg has no HEIF muxer.',
    status: 'handled',
    procedure: 'image.embedProfileInFile',
  },
  {
    id: 'jxl-codestream',
    group: 'Containers',
    title: 'JPEG XL codestream ICC embed/extract',
    detail:
      'Profile lives in codestream metadata, not a container box: extract decodes through ffmpeg/libjxl to a profile-carrying PNG, embed/strip re-encode losslessly from the decoded pixels with the chosen profile (still images; animation refuses by name). Pure container surgery refuses JXL by name.',
    status: 'handled',
    procedure: 'image.embedProfileInFile',
  },
  {
    id: 'profile-dialog',
    group: 'Policy',
    title: 'Missing/mismatched profile dialog on open',
    detail:
      'Use embedded / convert to working / assign working / discard, remembered per profile name; unrecognised profiles preserved by name, conversion from them refused by name.',
    status: 'handled',
    procedure: 'image.importFormat',
  },
  {
    id: 'assign-convert',
    group: 'Policy',
    title: 'Assign vs convert',
    detail:
      'Assign reinterprets values unchanged; convert goes through PCS XYZ keeping appearance, values change.',
    status: 'handled',
    procedure: 'image.colourProbe',
  },
  {
    id: 'mismatch-policy',
    group: 'Policy',
    title: 'Colour-management policies per mode',
    detail:
      'Preserve embedded / convert to working / off / ask per RGB, CMYK and gray, ask-on-mismatch and ask-on-missing warning toggles, remembered exceptions by profile name; persisted per account and honoured on open, place and load-into-stack.',
    status: 'handled',
    procedure: 'image.colourReport',
  },
  {
    id: 'intents',
    group: 'Policy',
    title: 'Rendering intents + black-point compensation',
    detail:
      'Relative (Bradford) and absolute exact for matrix profiles; perceptual/saturation stated approximations.',
    status: 'partial',
    procedure: 'image.colourProbe',
  },
  {
    id: 'proof-presets',
    group: 'Proofing',
    title: 'Proof presets',
    detail: 'Working CMYK, legacy Mac/Windows RGB, monitor RGB, internet sRGB.',
    status: 'handled',
    procedure: 'image.colourReport',
  },
  {
    id: 'colour-blindness',
    group: 'Proofing',
    title: 'Colour-blindness proof simulations',
    detail: 'Deuteranopia, protanopia, tritanopia simulation matrices.',
    status: 'handled',
    procedure: 'image.colourProbe',
  },
  {
    id: 'gamut-warning',
    group: 'Proofing',
    title: 'Gamut warning statistics',
    detail: 'Per-pixel out-of-gamut test against a target space over a real buffer.',
    status: 'handled',
    procedure: 'image.colourProbe',
  },
  {
    id: 'lab-deltae',
    group: 'Maths',
    title: 'XYZ/Lab conversion + ΔE76',
    detail: 'Bradford D50 PCS, reference-checked (sRGB red Lab).',
    status: 'handled',
    procedure: 'image.verifyColour',
  },
  {
    id: 'lut-cmyk',
    group: 'Profiles',
    title: 'LUT profiles + CMYK output profiles',
    detail:
      'Dockflow authors CMYK output profiles (prtr, Lab PCS) with A2B/B2A LUTs (mft2 default, mAB configurable; dot gain, ink limit and GCR configurable), parses and applies mft1/mft2/mAB/mBA LUTs for recognised authored profiles, and converts CMYK channel values to/from the working space through them. Profiles Dockflow did not author are preserved by name and conversion from them refuses by name.',
    status: 'handled',
    procedure: 'image.parseProfile',
  },
  {
    id: 'custom-rgb',
    group: 'Profiles',
    title: 'Custom RGB profile authoring',
    detail:
      'Dockflow authors a custom RGB matrix profile (mntr, XYZ PCS) with configurable primaries xy, white point xy and gamma; conversion reads the primaries/TRC tags inside the profile, so a customised build converts by its own matrix. It embeds into existing files and converts on open; it is not a document working space.',
    status: 'handled',
    procedure: 'image.embedProfileInFile',
  },
  {
    id: 'custom-ink',
    group: 'Profiles',
    title: 'Custom CMYK ink setup',
    detail:
      'CMYK builds (coated/uncoated/newsprint/custom) accept configurable solid ink colours, separation type GCR or UCR with UCR strength, black-generation curve strength, under-colour addition (UCA), total ink limit, process dot gain and spot ink colour with its own spot dot gain on the K plate; every value is baked into the A2B/B2A LUTs, so conversion follows the built table. A separate fifth spot channel is not authored.',
    status: 'handled',
    procedure: 'image.embedProfileInFile',
  },
  {
    id: 'gray-profile',
    group: 'Profiles',
    title: 'Gray profiles',
    detail:
      'Dockflow authors gray profiles (mntr, XYZ PCS, kTRC plus A2B/B2A LUTs; gamma and dot gain configurable) and converts gray channel values to/from the working space through them; unrecognised gray profiles refuse conversion by name.',
    status: 'handled',
    procedure: 'image.parseProfile',
  },
];

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchColourCases(query = ''): ColourCase[] {
  const q = fold(query.trim());
  if (!q) return COLOUR_CASES;
  return COLOUR_CASES.filter((c) => fold(`${c.group} ${c.title} ${c.detail}`).includes(q));
}

export function colourSummary() {
  return {
    total: COLOUR_CASES.length,
    handled: COLOUR_CASES.filter((c) => c.status === 'handled').length,
    partial: COLOUR_CASES.filter((c) => c.status === 'partial').length,
    groups: [...new Set(COLOUR_CASES.map((c) => c.group))],
  };
}

export type WorkingSpaceId = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';
export interface WorkingSpace {
  id: WorkingSpaceId;
  name: string;
  /** Primaries xy: r, g, b. */
  primaries: [[number, number], [number, number], [number, number]];
  white: [number, number];
  gamma: number;
}

export const WORKING_SPACES: WorkingSpace[] = [
  {
    id: 'srgb',
    name: 'sRGB IEC61966-2.1',
    primaries: [
      [0.64, 0.33],
      [0.3, 0.6],
      [0.15, 0.06],
    ],
    white: [0.3127, 0.329],
    gamma: 2.2,
  },
  {
    id: 'adobe-rgb',
    name: 'Adobe RGB (1998)',
    primaries: [
      [0.64, 0.33],
      [0.21, 0.71],
      [0.15, 0.06],
    ],
    white: [0.3127, 0.329],
    gamma: 2.2,
  },
  {
    id: 'prophoto',
    name: 'ProPhoto RGB',
    primaries: [
      [0.7347, 0.2653],
      [0.1596, 0.8404],
      [0.0366, 0.0001],
    ],
    white: [0.3457, 0.3585],
    gamma: 1.8,
  },
  {
    id: 'display-p3',
    name: 'Display P3',
    primaries: [
      [0.68, 0.32],
      [0.265, 0.69],
      [0.15, 0.06],
    ],
    white: [0.3127, 0.329],
    gamma: 2.2,
  },
];

export function workingSpace(id: string): WorkingSpace {
  return (WORKING_SPACES.find((s) => s.id === id) ?? WORKING_SPACES[0])!;
}

/**
 * Authored CMYK output profiles: a generic ink model (naive ink over
 * paper, dot-gain curve, paper-white scaling) baked into A2B/B2A
 * LUTs at build time. Parameters are defaults — every build accepts
 * overrides, and conversion reads the LUT inside the profile, so a
 * customised build converts by its own table.
 */
export type CmykProfileId =
  | 'dockflow-cmyk-coated'
  | 'dockflow-cmyk-uncoated'
  | 'dockflow-cmyk-newsprint'
  | 'dockflow-cmyk-custom';
export interface CmykProfileDef {
  id: CmykProfileId;
  name: string;
  /** Added ink at the 50% tone, 0..0.5 (0.14 = 50% prints as 64%). */
  dotGain: number;
  /** Total ink limit as a fraction sum (3 = 300%). */
  inkLimit: number;
  /** Grey-component replacement strength for separations, 0..1. */
  gcr: number;
  /** Paper white relative to the D50 PCS illuminant, XYZ ratios. */
  paperWhite: [number, number, number];
}
export const CMYK_PROFILES: CmykProfileDef[] = [
  {
    id: 'dockflow-cmyk-coated',
    name: 'Dockflow CMYK Coated',
    dotGain: 0.14,
    inkLimit: 3,
    gcr: 0.9,
    paperWhite: [0.98, 0.97, 0.95],
  },
  {
    id: 'dockflow-cmyk-uncoated',
    name: 'Dockflow CMYK Uncoated',
    dotGain: 0.22,
    inkLimit: 2.6,
    gcr: 0.8,
    paperWhite: [0.92, 0.9, 0.84],
  },
  {
    id: 'dockflow-cmyk-newsprint',
    name: 'Dockflow CMYK Newsprint',
    dotGain: 0.3,
    inkLimit: 2.4,
    gcr: 0.7,
    paperWhite: [0.88, 0.86, 0.78],
  },
  {
    id: 'dockflow-cmyk-custom',
    name: 'Dockflow CMYK Custom Ink',
    dotGain: 0.14,
    inkLimit: 3,
    gcr: 0.9,
    paperWhite: [0.98, 0.97, 0.95],
  },
];
export function cmykProfile(id: string): CmykProfileDef {
  return (CMYK_PROFILES.find((p) => p.id === id) ?? CMYK_PROFILES[0])!;
}

/**
 * Authored gray profiles (ICC gray encoding: 0 = paper white,
 * 255 = full black ink). Gamma and dot gain are build-time
 * configurable; the kTRC curve and A2B/B2A LUTs carry the result.
 */
export type GrayProfileId = 'dockflow-gray-gamma' | 'dockflow-gray-dotgain';
export interface GrayProfileDef {
  id: GrayProfileId;
  name: string;
  gamma: number;
  dotGain: number;
}
export const GRAY_PROFILES: GrayProfileDef[] = [
  { id: 'dockflow-gray-gamma', name: 'Dockflow Gray Gamma 2.2', gamma: 2.2, dotGain: 0 },
  { id: 'dockflow-gray-dotgain', name: 'Dockflow Gray Dot Gain 20%', gamma: 1, dotGain: 0.2 },
];
export function grayProfile(id: string): GrayProfileDef {
  return (GRAY_PROFILES.find((p) => p.id === id) ?? GRAY_PROFILES[0])!;
}

/**
 * Authored custom RGB profile: primaries, white point and gamma are
 * build-time configurable (defaults are the sRGB primaries/D65/2.2);
 * the fixed name is what recognition keys on, and conversion reads
 * the rXYZ/gXYZ/bXYZ/TRC tags inside the built profile.
 */
export type CustomRgbProfileId = 'dockflow-custom-rgb';
export const CUSTOM_RGB_PROFILE = {
  id: 'dockflow-custom-rgb' as CustomRgbProfileId,
  name: 'Dockflow Custom RGB',
  primaries: [
    [0.64, 0.33],
    [0.3, 0.6],
    [0.15, 0.06],
  ] as [[number, number], [number, number], [number, number]],
  white: [0.3127, 0.329] as [number, number],
  gamma: 2.2,
};

/** Solid ink colours as sRGB triples (0..255) at 100% ink. */
export interface InkColours {
  cyan: [number, number, number];
  magenta: [number, number, number];
  yellow: [number, number, number];
  black: [number, number, number];
}
export const DEFAULT_INK_COLOURS: InkColours = {
  cyan: [0, 255, 255],
  magenta: [255, 0, 255],
  yellow: [255, 255, 0],
  black: [0, 0, 0],
};

/** Every profile Dockflow authors: RGB matrix, CMYK LUT, gray LUT. */
export type AuthoredProfileId = WorkingSpaceId | CustomRgbProfileId | CmykProfileId | GrayProfileId;
export const AUTHORED_PROFILE_IDS: readonly AuthoredProfileId[] = [
  ...WORKING_SPACES.map((s) => s.id),
  CUSTOM_RGB_PROFILE.id,
  ...CMYK_PROFILES.map((p) => p.id),
  ...GRAY_PROFILES.map((p) => p.id),
];

/** Build-time options for an authored CMYK/gray profile. */
export interface AuthoredProfileOptions {
  /** Header rendering intent: 0 perceptual, 1 relative, 2 saturation, 3 absolute. */
  intent?: 0 | 1 | 2 | 3 | undefined;
  /** LUT tag encoding: lut16 (mft2, ICC v2) or lutAtoB/lutBtoA (mAB/mBA, ICC v4). */
  lutType?: 'mft2' | 'mAB' | undefined;
  /** Primary platform signature written at header offset 40. */
  platform?: string | undefined;
  dotGain?: number | undefined;
  inkLimit?: number | undefined;
  gcr?: number | undefined;
  gamma?: number | undefined;
  /** A2B CLUT grid points per channel (B2A uses 2n-1). */
  gridPoints?: number | undefined;
  /** Custom RGB primaries xy (r, g, b); each x,y in (0,1), x+y<=1. */
  primaries?: [[number, number], [number, number], [number, number]] | undefined;
  /** Custom RGB white point xy. */
  white?: [number, number] | undefined;
  /** CMYK solid ink colours (sRGB 0..255 at 100% ink). */
  inkColours?: { [K in keyof InkColours]?: InkColours[K] | undefined } | undefined;
  /** Separation type: grey-component replacement or under-colour removal. */
  separation?: 'gcr' | 'ucr' | undefined;
  /** UCR strength 0..1 (neutral-area under-colour removal). */
  ucr?: number | undefined;
  /** Black-generation curve strength 0..1 (0 light, 0.5 linear, 1 heavy). */
  blackGeneration?: number | undefined;
  /** Under-colour addition 0..1 (CMY added under black in shadow neutrals). */
  uca?: number | undefined;
  /** Spot ink colour (sRGB 0..255) printed on the K plate. */
  spotInkColour?: [number, number, number] | undefined;
  /** Spot dot gain 0..0.5 for the K/spot plate (defaults to dotGain). */
  spotDotGain?: number | undefined;
}
