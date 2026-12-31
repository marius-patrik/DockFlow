/**
 * Image slice 30 (§45): selection & masking verification catalogue
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type SelectionStatus = 'handled' | 'partial';
export interface SelectionCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: SelectionStatus;
  procedure: string;
}

export const SELECTION_CASES: SelectionCase[] = [
  {
    id: 'selection-algebra',
    group: 'Operations',
    title: 'Add / subtract / intersect / xor selection algebra',
    detail:
      'Union, difference, intersection and symmetric difference over alpha masks; partial alpha composes, never binarises.',
    status: 'handled',
    procedure: 'image.selectionProbe',
  },
  {
    id: 'feather',
    group: 'Operations',
    title: 'Feather selection (gaussian edge falloff)',
    detail:
      'Separable gaussian blur of the mask with radius mapped to sigma; interior stays 1, edge profile is monotonic.',
    status: 'handled',
    procedure: 'image.refineSelection',
  },
  {
    id: 'expand-contract',
    group: 'Operations',
    title: 'Expand / contract selection (Modify > Border family)',
    detail:
      'Morphological dilate/erode by whole pixels; contract of a thin shape can empty it, expand never shrinks coverage.',
    status: 'handled',
    procedure: 'image.selectionProbe',
  },
  {
    id: 'smooth',
    group: 'Operations',
    title: 'Smooth selection',
    detail: 'Majority filter rounds single-pixel spikes and notches without moving straight edges.',
    status: 'handled',
    procedure: 'image.selectionProbe',
  },
  {
    id: 'refine-edge',
    group: 'Select and Mask',
    title: 'Refine edge: radius, contrast, shift edge',
    detail:
      'Edge-band blur, contrast steepening around 50% and signed shift; smart radius weights by local edge strength.',
    status: 'partial',
    procedure: 'image.refineSelection',
  },
  {
    id: 'decontaminate',
    group: 'Select and Mask',
    title: 'Decontaminate colours',
    detail:
      'Unmultiplies foreground colour from semi-transparent edge pixels against the estimated background; alpha unchanged.',
    status: 'handled',
    procedure: 'image.selectionProbe',
  },
  {
    id: 'colour-range',
    group: 'Range',
    title: 'Colour Range: sampled colours + fuzziness',
    detail:
      'Distance falloff from sampled colours, localized-cluster distance weighting, skin-tone range preset.',
    status: 'handled',
    procedure: 'image.selectionProbe',
  },
  {
    id: 'focus-area',
    group: 'Range',
    title: 'Focus Area: in-focus selection',
    detail: 'Local gradient energy thresholded with falloff; flat regions stay unselected.',
    status: 'partial',
    procedure: 'image.selectionProbe',
  },
  {
    id: 'channel-calculations',
    group: 'Channels',
    title: 'Calculations / Apply Image channel maths',
    detail:
      'Multiply, screen, add, subtract, difference, overlay with scale, offset, invert and mask channel.',
    status: 'handled',
    procedure: 'image.selectionProbe',
  },
  {
    id: 'alpha-channel',
    group: 'Channels',
    title: 'Save / load selection as alpha channel',
    detail:
      'Mask serialises to 8-bit channel bytes and back; coverage, bounds, centroid and histogram statistics.',
    status: 'handled',
    procedure: 'image.selectionReport',
  },
  {
    id: 'marching-ants',
    group: 'Display',
    title: 'Marching ants 50% contour',
    detail:
      'Marching-squares contour segments at the 50% level with cumulative dash phase for the animated overlay.',
    status: 'handled',
    procedure: 'image.selectionReport',
  },
  {
    id: 'mask-density-quickmask',
    group: 'Display',
    title: 'Layer-mask density/feather + quick-mask overlay',
    detail:
      'Density scales mask strength toward reveal-all; quick mask composites overlay colour/opacity for masked or selected areas.',
    status: 'handled',
    procedure: 'image.selectionProbe',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchSelectionCases(query: string): SelectionCase[] {
  const needle = fold(query.trim());
  if (!needle) return SELECTION_CASES;
  return SELECTION_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function selectionSummary() {
  return {
    total: SELECTION_CASES.length,
    handled: SELECTION_CASES.filter((entry) => entry.status === 'handled').length,
    partial: SELECTION_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(SELECTION_CASES.map((entry) => entry.group))],
  };
}
