/**
 * Image slice 38 (§53): filters verification catalogue as data.
 * Pure; shared by panel, server probes and tests.
 */
export type FiltersStatus = 'handled' | 'partial';
export interface FiltersCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: FiltersStatus;
  procedure: string;
}

const probe = 'image.filtersProbe';
export const FILTERS_CASES: FiltersCase[] = [
  {
    id: 'blur-family',
    group: 'Blur',
    title: 'Average/Box/Gaussian/Blur More kernels',
    detail:
      'Separable box and gaussian kernels with clamped radius and edge-clamp sampling (no wrap bleed); Average is the whole-image mean; Blur More repeats Blur.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'blur-advanced',
    group: 'Blur',
    title: 'Motion/Radial/Surface/Smart blur',
    detail:
      'Motion directional sampling by angle/distance, Radial spin/zoom sampling about a centre, Surface/Smart edge-preserving bilateral with threshold. Lens Blur depth/iris and Shape Blur kernel assets partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'distort-family',
    group: 'Distort',
    title: 'Pinch/Spherize/Twirl/Ripple/ZigZag/Polar/Shear/Wave',
    detail:
      'Radial remaps with amount falloff, Polar Coordinates rect-to-polar and back, Shear by curve offsets, Wave sine generators. Displace/Glass/Ocean Ripple map-driven partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'noise-family',
    group: 'Noise',
    title: 'Add Noise/Median/Despeckle/Dust & Scratches',
    detail:
      'Seeded gaussian/uniform noise, monochromatic option; per-channel median; Despeckle and Dust & Scratches as median gated by threshold. Reduce Noise detail/sharpen partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'pixelate-family',
    group: 'Pixelate',
    title: 'Mosaic/Crystallize/Pointillize/Colour Halftone',
    detail:
      'Mosaic cell averages, seeded Voronoi Crystallize, Pointillize dots on paper colour, Colour Halftone dot screen by luminance. Facet/Fragment/Mezzotint partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'render-family',
    group: 'Render',
    title: 'Clouds/Difference Clouds/Fibers/Lens Flare',
    detail:
      'Seeded value-noise fBm between foreground/background, Difference Clouds absolute difference, Fibers vertical streak noise, Lens Flare radial falloff with ring. Lighting Effects/Tree/Flame/Picture Frame status partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'sharpen-family',
    group: 'Sharpen',
    title: 'Sharpen/Edges/More/Unsharp Mask',
    detail:
      'Sharpen kernels of increasing strength, Sharpen Edges gated by edge magnitude, Unsharp Mask amount/radius/threshold. Smart Sharpen remove-blur modes partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'stylize-family',
    group: 'Stylize',
    title: 'Emboss/Find Edges/Solarize/Diffuse/Tiles/Wind',
    detail:
      'Emboss directional kernel on grey, Sobel Find Edges inverted, Solarize threshold inversion, Diffuse seeded neighbour swap, Tiles offset grid, Wind horizontal streaks, Trace Contour iso-line. Extrude/Oil Paint partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'other-family',
    group: 'Other',
    title: 'Custom/High Pass/Maximum/Minimum/Offset/HSB-HSL',
    detail:
      'Custom 5x5 convolution with scale/offset, High Pass radius detail on 50% grey, Maximum/Minimum morphology, Offset wrap/repeat/transparent, HSB/HSL channel split values.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'gallery-family',
    group: 'Gallery',
    title: 'Artistic/Brush Strokes/Sketch/Texture coverage',
    detail:
      'Every gallery filter in FILTER_CATALOGUE is inventoried by group; representative approximations run (Cutout posterize, Film Grain, Halftone Pattern, Grain). Remaining gallery effects partial, never faked as exact.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'smart-filters-fade',
    group: 'Smart Filters',
    title: 'Smart filter stack, mask, blending, Fade, Last Filter',
    detail:
      'Stack add/reorder/delete/enable, per-filter blend-mode/opacity mix against the unfiltered base, mask density/feather mix, Fade is the same mix, Last Filter retains id and parameters for repeat.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'live-report-preview',
    group: 'Live document',
    title: 'Availability matrix + composite preview',
    detail:
      'Filter availability by colour mode and bit depth with greyed reasons; preview applies the chosen filter to the real server composite and returns PNG plus change statistics.',
    status: 'handled',
    procedure: 'image.filtersPreview',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchFiltersCases(query: string): FiltersCase[] {
  const needle = fold(query.trim());
  if (!needle) return FILTERS_CASES;
  return FILTERS_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function filtersSummary() {
  return {
    total: FILTERS_CASES.length,
    handled: FILTERS_CASES.filter((entry) => entry.status === 'handled').length,
    partial: FILTERS_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(FILTERS_CASES.map((entry) => entry.group))],
  };
}
