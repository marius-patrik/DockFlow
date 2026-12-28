/**
 * Image slice 31 (§46): layers & compositing verification catalogue
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type LayersStatus = 'handled' | 'partial';
export interface LayersCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: LayersStatus;
  procedure: string;
}

export const LAYERS_CASES: LayersCase[] = [
  {
    id: 'blend-modes',
    group: 'Blend',
    title: 'All 27 layer blend modes',
    detail:
      'Normal/dissolve, darken/lighten families, contrast (overlay to hard-mix), comparative (difference to divide), component (hue/saturation/color/luminosity) with PDF formulae.',
    status: 'handled',
    procedure: 'image.layersProbe',
  },
  {
    id: 'porter-duff',
    group: 'Blend',
    title: 'Porter-Duff source-over, partial alpha both sides',
    detail:
      'Straight-alpha compositing: out alpha sa + da(1-sa), colour premultiplied-weighted; transparent over transparent stays transparent.',
    status: 'handled',
    procedure: 'image.layersProbe',
  },
  {
    id: 'opacity-fill',
    group: 'Blend',
    title: 'Opacity vs fill opacity separation',
    detail:
      'Fill scales layer content alpha only; layer styles keep layer opacity, so fill 0 with a stroke style still shows the stroke.',
    status: 'handled',
    procedure: 'image.layersProbe',
  },
  {
    id: 'dissolve-behind-clear',
    group: 'Blend',
    title: 'Dissolve dither, Behind and Clear paint modes',
    detail:
      'Dissolve is deterministic hash dither (reproducible exports); Behind paints only transparent backdrop, Clear erases alpha keeping colour.',
    status: 'handled',
    procedure: 'image.layersProbe',
  },
  {
    id: 'clipping',
    group: 'Structure',
    title: 'Clipping masks and clipping chains',
    detail:
      'Clipped layer alpha multiplies by base alpha; consecutive clipped layers share the same base, unclipped layer ends the chain.',
    status: 'handled',
    procedure: 'image.layersProbe',
  },
  {
    id: 'groups',
    group: 'Structure',
    title: 'Groups: pass-through vs isolated blending',
    detail:
      'Pass-through children blend with the backdrop below the group; isolated groups composite first, then blend as one layer.',
    status: 'partial',
    procedure: 'image.layersProbe',
  },
  {
    id: 'adjustment-scope',
    group: 'Structure',
    title: 'Adjustment layer scoping',
    detail:
      'Unclipped adjustment affects everything below; clipped adjustment affects only its base layer, backdrop untouched.',
    status: 'handled',
    procedure: 'image.layersProbe',
  },
  {
    id: 'merge-flatten',
    group: 'Structure',
    title: 'Flatten / merge visible / merge down equivalence',
    detail:
      'Merging a stack into one layer and re-compositing reproduces the original composite pixel-for-pixel.',
    status: 'handled',
    procedure: 'image.layersProbe',
  },
  {
    id: 'blend-if',
    group: 'Advanced blending',
    title: 'Blend If split sliders (this / underlying layer)',
    detail:
      'Luminance and per-channel ramps with feathered split points fade the layer where this-layer or underlying values fall outside.',
    status: 'partial',
    procedure: 'image.layersProbe',
  },
  {
    id: 'channel-restrictions',
    group: 'Advanced blending',
    title: 'Channel restrictions (blend into R/G/B subsets)',
    detail: 'Excluded channels keep backdrop values exactly; included channels blend normally.',
    status: 'partial',
    procedure: 'image.layersProbe',
  },
  {
    id: 'knockout',
    group: 'Advanced blending',
    title: 'Knockout shallow / deep',
    detail:
      'Knockout layer alpha punches through to the group backdrop (shallow) or document background (deep).',
    status: 'partial',
    procedure: 'image.layersProbe',
  },
  {
    id: 'stack-report',
    group: 'Report',
    title: 'Live document layer-stack report',
    detail:
      'Kinds, blend modes in use, clipped/grouped counts, opacity/fill readout and composite statistics from the real document.',
    status: 'handled',
    procedure: 'image.layersReport',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchLayersCases(query: string): LayersCase[] {
  const needle = fold(query.trim());
  if (!needle) return LAYERS_CASES;
  return LAYERS_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function layersSummary() {
  return {
    total: LAYERS_CASES.length,
    handled: LAYERS_CASES.filter((entry) => entry.status === 'handled').length,
    partial: LAYERS_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(LAYERS_CASES.map((entry) => entry.group))],
  };
}
