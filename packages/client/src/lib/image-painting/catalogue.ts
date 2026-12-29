/**
 * Image slice 34 (§49): painting & brush verification catalogue
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type PaintingStatus = 'handled' | 'partial';
export interface PaintingCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: PaintingStatus;
  procedure: string;
}

const probe = 'image.paintingProbe';
export const PAINTING_CASES: PaintingCase[] = [
  {
    id: 'tip-profile',
    group: 'Brush tip',
    title: 'Tip profile: hardness, roundness, angle, flip',
    detail:
      'Elliptical tip alpha from size/hardness/roundness/angle with flip X/Y; pencil hard edge; wet-edge ring.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'dab-spacing',
    group: 'Brush tip',
    title: 'Dab spacing along stroke',
    detail:
      'Arc-length dab placement by spacing % of diameter, remainder carried across polyline segments.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'shape-dynamics',
    group: 'Dynamics',
    title: 'Shape dynamics jitter + control',
    detail:
      'Seeded size/angle/roundness jitter with off/fade/pressure/tilt/rotation control and minimum floors. Adobe RNG stream is proprietary.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'scattering',
    group: 'Dynamics',
    title: 'Scattering both axes, count jitter',
    detail: 'Seeded scatter offsets scaled by diameter, count and count jitter per dab step.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'texture-dual',
    group: 'Dynamics',
    title: 'Texture modes + dual brush',
    detail:
      'Texture depth/min-depth/invert across multiply/subtract/darken/overlay/dodge/burn/linear-burn/hard-mix/height; dual second-tip combine. Sampled tip assets stay §7 content.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'colour-dynamics',
    group: 'Dynamics',
    title: 'Colour dynamics per tip',
    detail:
      'Foreground/background jitter mix plus hue/saturation/brightness/purity jitter in HSL, seeded per tip.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'transfer-buildup',
    group: 'Transfer',
    title: 'Transfer opacity/flow + airbrush build-up',
    detail:
      'Opacity/flow jitter with control, dab alpha capped by opacity, build-up accumulation 1-(1-a)^n.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'smoothing',
    group: 'Stroke',
    title: 'Smoothing pulled-string + catch-up',
    detail:
      'Pulled-string radius anchor, catch-up on stroke end, zoom-adjusted radius; exponential smoothing stays in image-options.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'symmetry',
    group: 'Stroke',
    title: 'Symmetry painting transforms',
    detail:
      'Vertical, horizontal, dual axis, diagonal, parallel lines, radial/circle, mandala, spiral and wavy point transforms.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'mixer-brush',
    group: 'Mixer',
    title: 'Mixer brush wet/load/mix/flow',
    detail:
      'Reservoir load depletion, clean/load, canvas pickup by wet×mix. Per-bristle pickup is partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'eraser-bucket',
    group: 'Fill & erase',
    title: 'Eraser modes + bucket/magic tolerance',
    detail:
      'Brush/pencil/block eraser alpha; tolerance match and contiguous vs global flood coverage. Anti-aliased fringe partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'gradient-pattern',
    group: 'Fill & erase',
    title: 'Gradient types/stops + pattern tile',
    detail:
      'Linear/radial/angle/reflected/diamond parameter, colour/opacity stops with midpoint and reverse; pattern wrap with scale/angle. Live preview renders a seeded symmetry stroke.',
    status: 'handled',
    procedure: 'image.paintingPreview',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchPaintingCases(query: string): PaintingCase[] {
  const needle = fold(query.trim());
  if (!needle) return PAINTING_CASES;
  return PAINTING_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function paintingSummary() {
  return {
    total: PAINTING_CASES.length,
    handled: PAINTING_CASES.filter((entry) => entry.status === 'handled').length,
    partial: PAINTING_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(PAINTING_CASES.map((entry) => entry.group))],
  };
}
