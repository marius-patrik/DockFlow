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
      'Parser reports A2B/B2A tags; building LUT/CMYK profiles needs a profile-generation decision.',
    status: 'partial',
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
