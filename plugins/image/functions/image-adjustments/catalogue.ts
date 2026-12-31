/**
 * Image slice 35 (§50): adjustments & tone verification catalogue
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type AdjustmentsStatus = 'handled' | 'partial';
export interface AdjustmentsCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: AdjustmentsStatus;
  procedure: string;
}

const probe = 'image.adjustmentsProbe';
export const ADJUSTMENTS_CASES: AdjustmentsCase[] = [
  {
    id: 'brightness-contrast',
    group: 'Tone',
    title: 'Brightness/Contrast modern + legacy',
    detail:
      'Modern tangent contrast around mid-grey plus brightness shift; legacy linear slope. Adobe legacy constants are proprietary.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'levels',
    group: 'Tone',
    title: 'Levels input/output, gamma, auto, eyedroppers',
    detail:
      'Per-channel input black/white + gamma + output range LUT, histogram auto clip % endpoints, black/grey/white eyedropper solve.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'curves',
    group: 'Tone',
    title: 'Curves point/draw, presets, pencil-to-points',
    detail:
      'Monotone cubic (Fritsch–Carlson) point curve + LUT, preset point sets, draw-curve smoothing, Douglas–Peucker pencil simplification.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'exposure',
    group: 'Tone',
    title: 'Exposure/offset/gamma HDR float',
    detail:
      'EV exposure, offset and gamma correction in linear float with >255 headroom preserved for the 32-bit workflow.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'hue-saturation-vibrance',
    group: 'Colour',
    title: 'Hue/Saturation ranges, colourize, vibrance',
    detail:
      'Master + reds…magentas range weights with overlap, colourize, vibrance saturation-aware boost vs plain saturation.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'colour-balance',
    group: 'Colour',
    title: 'Colour Balance shadows/midtones/highlights',
    detail: 'Cyan-red/magenta-green/yellow-blue per tonal band with preserve-luminosity rescale.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'black-white-photo-filter',
    group: 'Colour',
    title: 'Black & White mix/tint + Photo Filter',
    detail:
      'Per-colour slider mix with preset filters (red/yellow/green/blue/infrared) and tint; photo filter colour/density with preserve luminosity.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'channel-mixer-selective',
    group: 'Colour',
    title: 'Channel Mixer, Selective Colour, Colour Lookup',
    detail:
      'Mixer matrix + constant + monochrome; selective CMYK relative/absolute per range; trilinear 3D LUT sampling. LUT file parsing stays §14.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'invert-posterize-threshold',
    group: 'Effects',
    title: 'Invert, Posterize, Threshold, Gradient Map',
    detail:
      'Invert, posterize levels, threshold against histogram level, gradient map stops/reverse over luminance.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'shadows-highlights-hdr',
    group: 'Tone',
    title: 'Shadows/Highlights + HDR Toning methods',
    detail:
      'Amount/tone/colour-correction/midtone-contrast/clip masks; HDR exposure-gamma, highlight compression, equalize, local adaptation. Radius blur/bilateral filter partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'match-replace-equalize-auto',
    group: 'Colour',
    title: 'Match/Replace Colour, Equalize, Auto, Variations',
    detail:
      'Mean/std match with intensity/fade/neutralize, fuzziness replace, CDF equalize, auto tone/contrast/colour policies, variations steps, desaturate.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'apply-image-calculations',
    group: 'Composite',
    title: 'Apply Image, Calculations, adjustment-layer mix',
    detail:
      'Source channel/invert/blend/opacity/mask/preserve-transparency, calculations result targets, clipped+masked adjustment-layer composition. Live preview renders a split test chart.',
    status: 'handled',
    procedure: 'image.adjustmentsPreview',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchAdjustmentsCases(query: string): AdjustmentsCase[] {
  const needle = fold(query.trim());
  if (!needle) return ADJUSTMENTS_CASES;
  return ADJUSTMENTS_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function adjustmentsSummary() {
  return {
    total: ADJUSTMENTS_CASES.length,
    handled: ADJUSTMENTS_CASES.filter((entry) => entry.status === 'handled').length,
    partial: ADJUSTMENTS_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(ADJUSTMENTS_CASES.map((entry) => entry.group))],
  };
}
