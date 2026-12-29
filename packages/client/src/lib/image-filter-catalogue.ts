/**
 * Slice 20 (§35): the complete Photoshop filter catalogue as data — every
 * filter named in .agents/notes/requirements/photoshop.md §35, grouped as Photoshop groups
 * them, with the default parameters the verification probe and the panel
 * apply with. Client-safe (no server imports); the engines live in
 * packages/server/src/image-filters.ts (45 classic) and
 * packages/server/src/image-filter-gallery.ts (68 gallery). Contract:
 * .agents/notes/plans/image-filter-verification.md.
 */

export interface FilterDefaults {
  radius?: number;
  amount?: number;
  angle?: number;
  distance?: number;
  threshold?: number;
  seed?: number;
  monochromatic?: boolean;
  cellSize?: number;
  centerX?: number;
  centerY?: number;
  offsetX?: number;
  offsetY?: number;
  wrap?: 'wrap' | 'repeat' | 'transparent';
  kernel?: number[];
  kernelScale?: number;
  kernelOffset?: number;
}

export interface FilterCatalogueEntry {
  id: string;
  label: string;
  group: string;
  defaults: FilterDefaults;
}

type Entry = readonly [id: string, label: string, defaults?: FilterDefaults];

const D: FilterDefaults = { radius: 4, amount: 1, seed: 7 };

export const FILTER_GROUPS: readonly { group: string; filters: readonly Entry[] }[] = [
  {
    group: 'Blur',
    filters: [
      ['average', 'Average', D],
      ['blur', 'Blur', D],
      ['blur-more', 'Blur More', D],
      ['box-blur', 'Box Blur', { radius: 6 }],
      ['gaussian-blur', 'Gaussian Blur', { radius: 6 }],
      ['lens-blur', 'Lens Blur', { radius: 8, amount: 1 }],
      ['motion-blur', 'Motion Blur', { distance: 16, angle: 30 }],
      ['radial-blur', 'Radial Blur', { amount: 24, centerX: 0.5, centerY: 0.5 }],
      ['shape-blur', 'Shape Blur', { radius: 6, amount: 1 }],
      ['smart-blur', 'Smart Blur', { radius: 4, threshold: 25 }],
      ['surface-blur', 'Surface Blur', { radius: 4, threshold: 25 }],
    ],
  },
  {
    group: 'Blur Gallery',
    filters: [
      ['field-blur', 'Field Blur', { radius: 10, amount: 1 }],
      ['iris-blur', 'Iris Blur', { radius: 10, amount: 1, centerX: 0.5, centerY: 0.5 }],
      ['tilt-shift', 'Tilt-Shift', { radius: 10, amount: 1, centerY: 0.5 }],
      ['path-blur', 'Path Blur', { distance: 18, angle: 20, amount: 1 }],
      ['spin-blur', 'Spin Blur', { amount: 30, centerX: 0.5, centerY: 0.5 }],
    ],
  },
  {
    group: 'Distort',
    filters: [
      ['displace', 'Displace', { amount: 1, seed: 7 }],
      ['glass', 'Glass', { cellSize: 8, amount: 1, seed: 7 }],
      ['ocean-ripple', 'Ocean Ripple', { radius: 6, amount: 1 }],
      ['pinch', 'Pinch', { amount: 0.8 }],
      ['polar-coordinates', 'Polar Coordinates', D],
      ['ripple', 'Ripple', { radius: 4, amount: 1 }],
      ['shear', 'Shear', { amount: 1 }],
      ['spherize', 'Spherize', { amount: 0.8 }],
      ['twirl', 'Twirl', { angle: 120 }],
      ['wave', 'Wave', { radius: 4, amount: 1 }],
      ['zigzag', 'ZigZag', { radius: 4, amount: 1 }],
    ],
  },
  {
    group: 'Noise',
    filters: [
      ['add-noise', 'Add Noise', { amount: 0.6, seed: 7 }],
      ['despeckle', 'Despeckle', D],
      ['dust-scratches', 'Dust & Scratches', { radius: 3, threshold: 10 }],
      ['median', 'Median', { radius: 3 }],
      ['reduce-noise', 'Reduce Noise', { radius: 3, amount: 0.8 }],
    ],
  },
  {
    group: 'Pixelate',
    filters: [
      ['colour-halftone', 'Colour Halftone', { cellSize: 6, amount: 1 }],
      ['crystallize', 'Crystallize', { cellSize: 10, seed: 7 }],
      ['facet', 'Facet', { radius: 3, amount: 1 }],
      ['fragment', 'Fragment', { radius: 4 }],
      ['mezzotint', 'Mezzotint', { seed: 7 }],
      ['mosaic', 'Mosaic', { cellSize: 10 }],
      ['pointillize', 'Pointillize', { cellSize: 10, seed: 7 }],
    ],
  },
  {
    group: 'Render',
    filters: [
      ['clouds', 'Clouds', { seed: 7 }],
      ['difference-clouds', 'Difference Clouds', { seed: 7 }],
      ['fibers', 'Fibers', { amount: 1, seed: 7 }],
      ['flame', 'Flame', { amount: 1, seed: 7, centerX: 0.5, centerY: 0.85 }],
      ['lens-flare', 'Lens Flare', { amount: 1, centerX: 0.7, centerY: 0.3 }],
      ['lighting-effects', 'Lighting Effects', { amount: 1, centerX: 0.35, centerY: 0.3 }],
      ['picture-frame', 'Picture Frame', { amount: 1, seed: 7 }],
      ['tree', 'Tree', { amount: 1, seed: 7, centerX: 0.5, centerY: 0.95 }],
    ],
  },
  {
    group: 'Sharpen',
    filters: [
      ['sharpen', 'Sharpen', D],
      ['sharpen-edges', 'Sharpen Edges', D],
      ['sharpen-more', 'Sharpen More', D],
      ['smart-sharpen', 'Smart Sharpen', { radius: 3, amount: 1.2 }],
      ['unsharp-mask', 'Unsharp Mask', { radius: 3, amount: 1.2, threshold: 0 }],
    ],
  },
  {
    group: 'Stylize',
    filters: [
      ['diffuse', 'Diffuse', { radius: 3, seed: 7 }],
      ['emboss', 'Emboss', { angle: 135, amount: 1 }],
      ['extrude', 'Extrude', { cellSize: 12, amount: 1 }],
      ['find-edges', 'Find Edges', D],
      ['oil-paint', 'Oil Paint', { radius: 4, amount: 1 }],
      ['solarize', 'Solarize', { threshold: 128 }],
      ['tiles', 'Tiles', { cellSize: 16, amount: 1, seed: 7 }],
      ['trace-contour', 'Trace Contour', { threshold: 128 }],
      ['wind', 'Wind', { radius: 4, seed: 7 }],
    ],
  },
  {
    group: 'Other',
    filters: [
      [
        'custom',
        'Custom',
        {
          kernel: [0, -1, 0, -1, 5, -1, 0, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          kernelScale: 1,
          kernelOffset: 0,
        },
      ],
      ['high-pass', 'High Pass', { radius: 4 }],
      ['hsb-hsl', 'HSB/HSL', { amount: 1 }],
      ['maximum', 'Maximum', { radius: 3 }],
      ['minimum', 'Minimum', { radius: 3 }],
      ['offset', 'Offset', { offsetX: 12, offsetY: 8, wrap: 'wrap' }],
    ],
  },
  {
    group: 'Artistic',
    filters: [
      ['coloured-pencil', 'Coloured Pencil', { radius: 3, amount: 1, seed: 7 }],
      ['cutout', 'Cutout', { radius: 3, amount: 1 }],
      ['dry-brush', 'Dry Brush', { radius: 3, amount: 1, seed: 7 }],
      ['film-grain', 'Film Grain', { amount: 0.7, seed: 7 }],
      ['fresco', 'Fresco', { radius: 3, amount: 1, seed: 7 }],
      ['neon-glow', 'Neon Glow', { radius: 4, amount: 1 }],
      ['paint-daubs', 'Paint Daubs', { radius: 4, amount: 1, seed: 7 }],
      ['palette-knife', 'Palette Knife', { radius: 4, amount: 1 }],
      ['plastic-wrap', 'Plastic Wrap', { radius: 4, amount: 1 }],
      ['poster-edges', 'Poster Edges', { radius: 3, amount: 1 }],
      ['rough-pastels', 'Rough Pastels', { radius: 3, amount: 1, seed: 7 }],
      ['smudge-stick', 'Smudge Stick', { radius: 4, amount: 1, angle: 45 }],
      ['sponge', 'Sponge', { radius: 3, amount: 1, seed: 7 }],
      ['underpainting', 'Underpainting', { radius: 4, amount: 1, seed: 7 }],
      ['watercolour', 'Watercolour', { radius: 4, amount: 1, seed: 7 }],
    ],
  },
  {
    group: 'Brush Strokes',
    filters: [
      ['accented-edges', 'Accented Edges', { radius: 3, amount: 1 }],
      ['angled-strokes', 'Angled Strokes', { radius: 4, amount: 1, angle: 45 }],
      ['crosshatch', 'Crosshatch', { radius: 3, amount: 1, seed: 7 }],
      ['dark-strokes', 'Dark Strokes', { radius: 3, amount: 1, angle: 30 }],
      ['ink-outlines', 'Ink Outlines', { radius: 3, amount: 1 }],
      ['spatter', 'Spatter', { radius: 4, amount: 1, seed: 7 }],
      ['sprayed-strokes', 'Sprayed Strokes', { radius: 4, amount: 1, angle: 60, seed: 7 }],
      ['sumi-e', 'Sumi-e', { radius: 4, amount: 1 }],
    ],
  },
  {
    group: 'Sketch',
    filters: [
      ['bas-relief', 'Bas Relief', { radius: 3, amount: 1, angle: 135 }],
      ['chalk-charcoal', 'Chalk & Charcoal', { radius: 3, amount: 1, seed: 7 }],
      ['charcoal', 'Charcoal', { radius: 3, amount: 1, seed: 7 }],
      ['chrome', 'Chrome', { radius: 4, amount: 1 }],
      ['conte-crayon', 'Conté Crayon', { radius: 3, amount: 1, seed: 7 }],
      ['graphic-pen', 'Graphic Pen', { radius: 3, amount: 1, angle: 45 }],
      ['halftone-pattern', 'Halftone Pattern', { cellSize: 6, amount: 1 }],
      ['note-paper', 'Note Paper', { radius: 3, amount: 1, seed: 7 }],
      ['photocopy', 'Photocopy', { radius: 3, amount: 1 }],
      ['plaster', 'Plaster', { radius: 4, amount: 1, angle: 120 }],
      ['reticulation', 'Reticulation', { amount: 1, seed: 7 }],
      ['stamp', 'Stamp', { radius: 3, amount: 1 }],
      ['torn-edges', 'Torn Edges', { radius: 3, amount: 1, seed: 7 }],
      ['water-paper', 'Water Paper', { radius: 4, amount: 1, seed: 7 }],
    ],
  },
  {
    group: 'Texture',
    filters: [
      ['craquelure', 'Craquelure', { cellSize: 12, amount: 1, seed: 7 }],
      ['grain', 'Grain', { amount: 0.8, seed: 7 }],
      ['mosaic-tiles', 'Mosaic Tiles', { cellSize: 12, amount: 1 }],
      ['patchwork', 'Patchwork', { cellSize: 12, amount: 1, seed: 7 }],
      ['stained-glass', 'Stained Glass', { cellSize: 12, amount: 1, seed: 7 }],
      ['texturizer', 'Texturizer', { cellSize: 8, amount: 1, seed: 7 }],
    ],
  },
  {
    group: 'Workspaces',
    filters: [
      ['adaptive-wide-angle', 'Adaptive Wide Angle', { amount: 1 }],
      ['camera-raw-filter', 'Camera Raw Filter', { radius: 3, amount: 1 }],
      ['lens-correction', 'Lens Correction', { amount: 1 }],
      ['liquify', 'Liquify', { amount: 1, centerX: 0.5, centerY: 0.5 }],
      ['vanishing-point', 'Vanishing Point', { amount: 1 }],
    ],
  },
];

export const FILTER_CATALOGUE: FilterCatalogueEntry[] = FILTER_GROUPS.flatMap(
  ({ group, filters }) =>
    filters.map(([id, label, defaults]) => ({ id, label, group, defaults: defaults ?? D })),
);

export function filterById(id: string): FilterCatalogueEntry | undefined {
  return FILTER_CATALOGUE.find((f) => f.id === id);
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchFilters(query: string): FilterCatalogueEntry[] {
  const q = fold(query.trim());
  if (!q) return FILTER_CATALOGUE;
  return FILTER_CATALOGUE.filter(
    (f) => fold(f.label).includes(q) || fold(f.id).includes(q) || fold(f.group).includes(q),
  );
}

export function filterCatalogueSummary() {
  return {
    total: FILTER_CATALOGUE.length,
    groups: FILTER_GROUPS.map(({ group, filters }) => ({ group, count: filters.length })),
  };
}
