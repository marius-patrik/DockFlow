/**
 * Slice 17: presets & content libraries (§32).
 *
 * Built-in preset sets for every Photoshop preset type (brushes,
 * swatches, gradients, patterns, styles, shapes, tool presets, action
 * sets, workspaces, contours, colour lookup, camera raw, skies,
 * artboard/device and new-document presets) as real data payloads the
 * existing engines consume — brush dynamics, gradient stops, layer
 * style effects, action steps, LUT grades, raw settings, document
 * specs. User presets live in groups/folders with reorder, search
 * across every type (diacritics-folded), thumbnail descriptors at
 * four sizes, and a versioned JSON file container for export/import
 * (Adobe-binary .abr/.grd/.pat/.tpl/.csh remain status-only, as in
 * §26). Sample images are procedural SVG scenes the server renders
 * to real documents; tutorials are in-app step lists with honest
 * file status. Pure logic only — persistence is the server's job.
 */

export const PRESET_CONTENT_TYPES = [
  'brushes',
  'swatches',
  'gradients',
  'patterns',
  'styles',
  'shapes',
  'tools',
  'actions',
  'workspaces',
  'contours',
  'colour-lookup',
  'camera-raw',
  'skies',
  'artboards',
  'new-documents',
] as const;
export type PresetContentType = (typeof PRESET_CONTENT_TYPES)[number];

export interface PresetContentItem {
  id: string;
  type: PresetContentType;
  name: string;
  group: string;
  tags: string[];
  data: Record<string, unknown>;
}

export interface PresetSet {
  id: string;
  type: PresetContentType;
  name: string;
  description: string;
  items: PresetContentItem[];
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function item(
  type: PresetContentType,
  group: string,
  name: string,
  tags: string[],
  data: Record<string, unknown>,
): PresetContentItem {
  return { id: `${type}:${slug(group)}:${slug(name)}`, type, name, group, tags, data };
}

function set(
  type: PresetContentType,
  name: string,
  description: string,
  items: PresetContentItem[],
): PresetSet {
  return { id: `${type}:${slug(name)}`, type, name, description, items };
}

const brush = (
  group: string,
  name: string,
  tags: string[],
  size: number,
  hardness: number,
  extra: Record<string, unknown> = {},
) =>
  item('brushes', group, name, tags, {
    size,
    hardness,
    spacing: 10,
    flow: 100,
    opacity: 100,
    angle: 0,
    roundness: 100,
    texture: 'none',
    scatter: 0,
    ...extra,
  });

const swatches = (group: string, entries: [string, string][]) =>
  entries.map(([name, hex]) => item('swatches', group, name, ['colour'], { hex }));

const gradient = (
  group: string,
  name: string,
  tags: string[],
  stops: [number, string, number?][],
) =>
  item('gradients', group, name, tags, {
    kind: 'linear',
    stops: stops.map(([offset, color, opacity]) => ({ offset, color, opacity: opacity ?? 100 })),
  });

export const BUILTIN_PRESET_SETS: PresetSet[] = [
  // ------------------------------------------------------------ brushes
  set('brushes', 'General Brushes', 'Everyday round brushes', [
    brush('General Brushes', 'Soft Round', ['round', 'soft'], 100, 0),
    brush('General Brushes', 'Soft Round Pressure Size', ['round', 'pressure'], 100, 0, {
      pressureSize: true,
    }),
    brush('General Brushes', 'Hard Round', ['round', 'hard'], 50, 100),
    brush('General Brushes', 'Hard Round Pressure Opacity', ['round', 'pressure'], 50, 100, {
      pressureOpacity: true,
    }),
    brush('General Brushes', 'Soft Round 30%', ['round', 'soft'], 30, 0, { opacity: 30 }),
    brush('General Brushes', 'Airbrush Soft', ['airbrush', 'soft'], 200, 0, {
      flow: 20,
      spacing: 5,
    }),
  ]),
  set('brushes', 'Dry Media', 'Pencil, charcoal, pastel and chalk', [
    brush('Dry Media', 'Pencil Graphite', ['pencil', 'sketch'], 8, 80, {
      texture: 'grain',
      spacing: 4,
    }),
    brush('Dry Media', 'Charcoal Rough', ['charcoal', 'rough'], 60, 20, {
      texture: 'charcoal',
      scatter: 15,
      angle: -30,
      roundness: 60,
    }),
    brush('Dry Media', 'Pastel Soft', ['pastel', 'soft'], 80, 10, {
      texture: 'paper',
      flow: 60,
    }),
    brush('Dry Media', 'Chalk Edge', ['chalk'], 40, 40, { texture: 'chalk', scatter: 25 }),
    brush('Dry Media', 'Conte Crayon', ['crayon', 'sketch'], 20, 60, {
      texture: 'grain',
      angle: 45,
      roundness: 50,
    }),
  ]),
  set('brushes', 'Wet Media', 'Watercolour and oil paint behaviour', [
    brush('Wet Media', 'Watercolour Wash', ['watercolour', 'wash'], 150, 0, {
      flow: 35,
      opacity: 70,
      texture: 'paper',
    }),
    brush('Wet Media', 'Watercolour Edge Darken', ['watercolour'], 80, 30, {
      flow: 50,
      texture: 'paper',
    }),
    brush('Wet Media', 'Oil Impasto', ['oil', 'paint'], 70, 60, {
      texture: 'canvas',
      spacing: 6,
      angle: 20,
      roundness: 70,
    }),
    brush('Wet Media', 'Gouache Flat', ['gouache', 'flat'], 60, 90, {
      angle: 0,
      roundness: 35,
    }),
  ]),
  set('brushes', 'Special Effects', 'Scatter and stamp brushes', [
    brush('Special Effects', 'Splatter', ['splatter', 'scatter'], 120, 100, {
      scatter: 90,
      spacing: 35,
      texture: 'splatter',
    }),
    brush('Special Effects', 'Stars', ['stars', 'stamp'], 90, 100, {
      scatter: 70,
      spacing: 60,
      texture: 'star',
    }),
    brush('Special Effects', 'Foliage', ['leaves', 'nature'], 110, 80, {
      scatter: 60,
      spacing: 25,
      texture: 'leaf',
    }),
    brush('Special Effects', 'Clouds', ['clouds', 'soft'], 250, 0, {
      flow: 40,
      texture: 'cloud',
      scatter: 30,
    }),
    brush('Special Effects', 'Smoke', ['smoke', 'soft'], 180, 0, {
      flow: 25,
      texture: 'smoke',
      scatter: 40,
    }),
  ]),
  set('brushes', 'Legacy Brushes', 'Classic pre-CC brush behaviour', [
    brush('Legacy Brushes', 'Legacy Soft Round', ['legacy', 'round'], 65, 0),
    brush('Legacy Brushes', 'Legacy Hard Round', ['legacy', 'round'], 45, 100),
    brush('Legacy Brushes', 'Legacy Airbrush', ['legacy', 'airbrush'], 140, 0, { flow: 15 }),
    brush('Legacy Brushes', 'Legacy Flat Bristle', ['legacy', 'bristle'], 55, 70, {
      roundness: 40,
      texture: 'bristle',
    }),
  ]),

  // ----------------------------------------------------------- swatches
  set(
    'swatches',
    'Default Swatches',
    'Greys and primaries',
    swatches('Default Swatches', [
      ['Black', '#000000'],
      ['Dark Grey', '#404040'],
      ['Mid Grey', '#808080'],
      ['Light Grey', '#c0c0c0'],
      ['White', '#ffffff'],
      ['Red', '#ed1c24'],
      ['Green', '#22b14c'],
      ['Blue', '#3f48cc'],
      ['Yellow', '#fff200'],
      ['Cyan', '#00a2e8'],
      ['Magenta', '#ec008c'],
    ]),
  ),
  set(
    'swatches',
    'Skin Tones',
    'Portrait skin range',
    swatches('Skin Tones', [
      ['Porcelain', '#f6e0d2'],
      ['Fair', '#f1c6a5'],
      ['Light Tan', '#e0ac82'],
      ['Golden', '#c68642'],
      ['Warm Brown', '#a0663a'],
      ['Deep Brown', '#7c4a2d'],
      ['Rich Ebony', '#4a2c1a'],
      ['Blush', '#e8a598'],
    ]),
  ),
  set(
    'swatches',
    'Landscape',
    'Sky, foliage and earth',
    swatches('Landscape', [
      ['Sky Blue', '#87bfe8'],
      ['Deep Sky', '#2e6fb7'],
      ['Meadow', '#6aae4f'],
      ['Forest', '#2f5d33'],
      ['Sand', '#e3cf9f'],
      ['Clay', '#b56545'],
      ['Slate', '#5a6a72'],
      ['Sunset Orange', '#f28c4b'],
    ]),
  ),
  set(
    'swatches',
    'Pastel',
    'Soft pastel palette',
    swatches('Pastel', [
      ['Pastel Pink', '#f8c8dc'],
      ['Pastel Peach', '#ffd9b3'],
      ['Pastel Yellow', '#fff3b0'],
      ['Pastel Mint', '#b8e6c9'],
      ['Pastel Blue', '#b3d9f2'],
      ['Pastel Lilac', '#d5c6f0'],
    ]),
  ),
  set(
    'swatches',
    'Neon',
    'High-chroma neon',
    swatches('Neon', [
      ['Neon Pink', '#ff2e88'],
      ['Neon Cyan', '#00f0ff'],
      ['Neon Lime', '#a6ff00'],
      ['Neon Violet', '#8b2eff'],
      ['Neon Orange', '#ff7a00'],
    ]),
  ),

  // ---------------------------------------------------------- gradients
  set('gradients', 'Basics', 'Foreground, rainbow and neutrals', [
    gradient(
      'Basics',
      'Foreground to Background',
      ['basic'],
      [
        [0, '#000000'],
        [100, '#ffffff'],
      ],
    ),
    gradient(
      'Basics',
      'Foreground to Transparent',
      ['fade', 'transparent'],
      [
        [0, '#000000', 100],
        [100, '#000000', 0],
      ],
    ),
    gradient(
      'Basics',
      'Black to White',
      ['grey'],
      [
        [0, '#000000'],
        [100, '#ffffff'],
      ],
    ),
    gradient(
      'Basics',
      'Rainbow',
      ['spectrum'],
      [
        [0, '#ff0000'],
        [20, '#ff8000'],
        [40, '#ffff00'],
        [60, '#00c000'],
        [80, '#0040ff'],
        [100, '#8000ff'],
      ],
    ),
  ]),
  set('gradients', 'Sky & Nature', 'Sunset, ocean and forest', [
    gradient(
      'Sky & Nature',
      'Sunset',
      ['sky', 'warm'],
      [
        [0, '#2b1055'],
        [45, '#7597de'],
        [75, '#f28c4b'],
        [100, '#ffd194'],
      ],
    ),
    gradient(
      'Sky & Nature',
      'Ocean Depth',
      ['water', 'blue'],
      [
        [0, '#a8e6ff'],
        [50, '#1e7fb8'],
        [100, '#062a4a'],
      ],
    ),
    gradient(
      'Sky & Nature',
      'Forest Mist',
      ['green'],
      [
        [0, '#e8f5e0'],
        [55, '#6aae4f'],
        [100, '#1e4023'],
      ],
    ),
    gradient(
      'Sky & Nature',
      'Golden Hour',
      ['warm', 'photo'],
      [
        [0, '#3a1c00'],
        [60, '#c97b2d'],
        [100, '#ffe3a3'],
      ],
    ),
  ]),
  set('gradients', 'Metals', 'Chrome, gold and copper', [
    gradient(
      'Metals',
      'Chrome',
      ['metal', 'silver'],
      [
        [0, '#f5f7fa'],
        [35, '#8a94a6'],
        [52, '#e8edf2'],
        [70, '#5a6472'],
        [100, '#cfd6de'],
      ],
    ),
    gradient(
      'Metals',
      'Gold',
      ['metal', 'gold'],
      [
        [0, '#fff3b0'],
        [40, '#d4af37'],
        [60, '#f9e27d'],
        [100, '#8a6d1f'],
      ],
    ),
    gradient(
      'Metals',
      'Copper',
      ['metal', 'copper'],
      [
        [0, '#ffd9c4'],
        [45, '#b87333'],
        [100, '#6e3f1d'],
      ],
    ),
  ]),

  // ----------------------------------------------------------- patterns
  set(
    'patterns',
    'Basic Patterns',
    'Procedural tile patterns',
    (
      [
        ['Checkerboard', 'checker', ['#000000', '#ffffff'], 32],
        ['Diagonal Stripes', 'stripes', ['#204060', '#e8f0f8'], 24],
        ['Polka Dots', 'dots', ['#c0392b', '#fdfefe'], 40],
        ['Grid', 'grid', ['#7f8c8d', '#ffffff'], 32],
        ['Brick', 'brick', ['#a0522d', '#e8dcc8'], 64],
        ['Carbon Fibre', 'carbon', ['#1a1a1a', '#3a3a3a'], 16],
        ['Herringbone', 'herringbone', ['#5d6d7e', '#d6eaf8'], 48],
        ['Noise Grain', 'noise', ['#808080', '#a0a0a0'], 128],
      ] as [string, string, string[], number][]
    ).map(([name, kind, colors, tile]) =>
      item('patterns', 'Basic Patterns', name, ['tile', kind], { kind, colors, tile, scale: 100 }),
    ),
  ),

  // ------------------------------------------------------------- styles
  set(
    'styles',
    'Layer Styles',
    'One-click effect combinations',
    (
      [
        ['Soft Drop Shadow', { dropShadow: { angle: 120, distance: 8, size: 16, opacity: 45 } }],
        ['Hard Drop Shadow', { dropShadow: { angle: 120, distance: 6, size: 0, opacity: 80 } }],
        ['Outer Glow Blue', { outerGlow: { color: '#3fa9f5', size: 24, opacity: 75 } }],
        ['Inner Glow Warm', { innerGlow: { color: '#ffb347', size: 18, opacity: 60 } }],
        ['Bevel Emboss Up', { bevel: { style: 'inner', depth: 120, size: 8, angle: 120 } }],
        ['Stroke Outline', { stroke: { size: 4, position: 'outside', color: '#000000' } }],
        [
          'Chrome Text',
          {
            gradientOverlay: { gradient: 'Chrome', angle: 90 },
            bevel: { style: 'inner', depth: 150, size: 6, angle: 90 },
            dropShadow: { angle: 90, distance: 4, size: 8, opacity: 50 },
          },
        ],
        ['Satin Sheen', { satin: { color: '#ffffff', distance: 14, size: 20, opacity: 35 } }],
      ] as [string, Record<string, unknown>][]
    ).map(([name, effects]) => item('styles', 'Layer Styles', name, ['effects'], { effects })),
  ),

  // ------------------------------------------------------------- shapes
  set(
    'shapes',
    'Custom Shapes',
    'Vector shape presets',
    (
      [
        ['Arrow Right', 'arrow', 'M0 35 H60 V15 L100 50 L60 85 V65 H0 Z'],
        [
          'Star 5',
          'star',
          'M50 0 L62 38 L100 38 L69 61 L81 100 L50 76 L19 100 L31 61 L0 38 L38 38 Z',
        ],
        [
          'Heart',
          'heart',
          'M50 88 C20 62 5 45 5 28 C5 12 18 4 31 4 C41 4 48 9 50 15 C52 9 59 4 69 4 C82 4 95 12 95 28 C95 45 80 62 50 88 Z',
        ],
        ['Speech Bubble', 'bubble', 'M8 8 H92 V68 H42 L22 92 V68 H8 Z'],
        ['Lightning', 'bolt', 'M55 0 L15 55 H42 L32 100 L80 38 H52 Z'],
        [
          'Gear',
          'gear',
          'M50 20 a30 30 0 1 0 0 60 a30 30 0 1 0 0-60 M50 38 a12 12 0 1 1 0 24 a12 12 0 1 1 0-24',
        ],
        ['Check Mark', 'check', 'M8 55 L38 85 L92 15 L78 5 L38 58 L22 42 Z'],
        [
          'Location Pin',
          'pin',
          'M50 98 C50 98 12 62 12 36 a38 38 0 1 1 76 0 C88 62 50 98 50 98 M50 50 a14 14 0 1 1 0-28 a14 14 0 1 1 0 28',
        ],
      ] as [string, string, string][]
    ).map(([name, kind, path]) =>
      item('shapes', 'Custom Shapes', name, ['vector', kind], {
        kind,
        path,
        viewBox: '0 0 100 100',
      }),
    ),
  ),

  // -------------------------------------------------------------- tools
  set(
    'tools',
    'Tool Presets',
    'Saved tool + options combinations',
    (
      [
        ['Crop 16:9 Web', 'Crop', { ratioPreset: '16:9', deleteCroppedPixels: false }],
        ['Crop Square Social', 'Crop', { ratioPreset: '1:1' }],
        ['Soft Brush 100', 'Brush', { size: 100, hardness: 0, opacity: 100 }],
        ['Clone Aligned Sample All', 'Clone Stamp', { aligned: true, sample: 'all-layers' }],
        ['Magic Wand 32 Contiguous', 'Magic Wand', { tolerance: 32, contiguous: true }],
        [
          'Gradient Sunset Linear',
          'Gradient',
          { gradient: 'Sunset', kind: 'linear', dither: true },
        ],
        ['Type Heading 48', 'Horizontal Type', { size: 48, alignment: 'left' }],
        ['Zoom Fit', 'Zoom', { zoom: 'fit' }],
      ] as [string, string, Record<string, unknown>][]
    ).map(([name, tool, options]) =>
      item('tools', 'Tool Presets', name, ['tool', slug(tool)], { tool, options }),
    ),
  ),

  // ------------------------------------------------------------ actions
  set(
    'actions',
    'Default Actions',
    'Recorded step sequences',
    (
      [
        [
          'Web Resize 1600',
          [
            { kind: 'resize', params: { width: 1600, keepAspect: true } },
            { kind: 'adjust', params: { adjustment: 'sharpen', amount: 40 } },
            { kind: 'export', params: { format: 'jpeg', quality: 82 } },
          ],
        ],
        [
          'Sepia Tone',
          [
            { kind: 'adjust', params: { adjustment: 'black-white' } },
            {
              kind: 'adjust',
              params: { adjustment: 'photo-filter', color: '#c8a165', density: 45 },
            },
          ],
        ],
        [
          'Vignette',
          [{ kind: 'filter', params: { filter: 'lens-correction', vignette: -60, midpoint: 40 } }],
        ],
        [
          'Sharpen for Print',
          [
            {
              kind: 'filter',
              params: { filter: 'unsharp-mask', amount: 120, radius: 1.2, threshold: 2 },
            },
          ],
        ],
        [
          'Flatten & Save PSD Copy',
          [
            { kind: 'flatten', params: {} },
            { kind: 'export', params: { format: 'psd' } },
          ],
        ],
      ] as [string, Record<string, unknown>[]][]
    ).map(([name, steps]) => item('actions', 'Default Actions', name, ['batch'], { steps })),
  ),

  // --------------------------------------------------------- workspaces
  set(
    'workspaces',
    'Workspaces',
    'Panel layouts (§22)',
    ['Essentials', '3D', 'Graphic and Web', 'Motion', 'Painting', 'Photography', 'Typography'].map(
      (name) => item('workspaces', 'Workspaces', name, ['layout'], { workspace: name }),
    ),
  ),

  // ----------------------------------------------------------- contours
  set(
    'contours',
    'Contours',
    'Effect falloff curves',
    (
      [
        [
          'Linear',
          [
            [0, 0],
            [100, 100],
          ],
        ],
        [
          'Gaussian',
          [
            [0, 0],
            [25, 18],
            [50, 55],
            [75, 88],
            [100, 100],
          ],
        ],
        [
          'Cone',
          [
            [0, 100],
            [100, 0],
          ],
        ],
        [
          'Ring',
          [
            [0, 0],
            [30, 90],
            [55, 100],
            [80, 40],
            [100, 0],
          ],
        ],
        [
          'Cove Deep',
          [
            [0, 100],
            [35, 30],
            [70, 55],
            [100, 100],
          ],
        ],
        [
          'Rolling Slope',
          [
            [0, 20],
            [30, 85],
            [60, 30],
            [100, 80],
          ],
        ],
      ] as [string, [number, number][]][]
    ).map(([name, points]) => item('contours', 'Contours', name, ['curve'], { points })),
  ),

  // ------------------------------------------------------ colour lookup
  set(
    'colour-lookup',
    'Colour Lookup',
    '3D LUT grades (.cube)',
    (
      [
        ['Identity', 'identity'],
        ['Warm Film', 'warm'],
        ['Cool Shade', 'cool'],
        ['Mono Contrast', 'mono'],
        ['Punch Contrast', 'contrast'],
        ['Teal & Orange', 'warm'],
        ['Faded Matte', 'cool'],
      ] as [string, string][]
    ).map(([name, grade]) =>
      item('colour-lookup', 'Colour Lookup', name, ['lut', 'grade'], { grade, size: 33 }),
    ),
  ),

  // --------------------------------------------------------- camera raw
  set(
    'camera-raw',
    'Camera Raw Presets',
    'Develop settings (§16)',
    (
      [
        ['Auto Tone', { exposure: 0.3, contrast: 15, highlights: -30, shadows: 35 }],
        ['Punch', { profile: 'vivid', contrast: 25, clarity: 30, vibrance: 30 }],
        ['Soft Portrait', { profile: 'portrait', contrast: -10, shadows: 25, texture: -20 }],
        ['Monochrome', { profile: 'monochrome', contrast: 20, grainAmount: 25 }],
        ['Landscape Vivid', { profile: 'landscape', vibrance: 35, clarity: 20, dehaze: 15 }],
        ['Low Light', { exposure: 0.8, shadows: 50, noiseReduction: 40 }],
      ] as [string, Record<string, unknown>][]
    ).map(([name, settings]) =>
      item('camera-raw', 'Camera Raw Presets', name, ['raw', 'develop'], { settings }),
    ),
  ),

  // --------------------------------------------------------------- skies
  set(
    'skies',
    'Sky Presets',
    'Sky replacement skies (§18)',
    (
      [
        ['Clear Noon', ['#3a7bd5', '#a8d8f0'], 50, 18, 10],
        ['Golden Sunset', ['#2b1055', '#f28c4b', '#ffd194'], 72, 62, 25],
        ['Storm Clouds', ['#2c3e50', '#7f8c9b'], 30, 12, 85],
        ['Night Stars', ['#050510', '#1b2a4a'], 80, 15, 5],
        ['Dawn Pink', ['#5b7fb8', '#f8c8dc', '#fff0e0'], 25, 55, 20],
      ] as [string, string[], number, number, number][]
    ).map(([name, colors, sunX, sunY, clouds]) =>
      item('skies', 'Sky Presets', name, ['sky'], {
        stops: colors.map((color, i) => ({
          offset: Math.round((i / Math.max(1, colors.length - 1)) * 100),
          color,
          opacity: 100,
        })),
        sun: { x: sunX, y: sunY },
        clouds,
      }),
    ),
  ),

  // ----------------------------------------------------------- artboards
  set(
    'artboards',
    'Artboard & Device Presets',
    'Canvas sizes for devices and print',
    (
      [
        ['iPhone 15 Pro', 1179, 2556, 460],
        ['iPad Pro 11', 1668, 2388, 264],
        ['Desktop HD', 1920, 1080, 72],
        ['Desktop 4K', 3840, 2160, 72],
        ['A4 Print', 2480, 3508, 300],
        ['A3 Print', 3508, 4961, 300],
        ['Square Social 1080', 1080, 1080, 72],
        ['Story 9:16', 1080, 1920, 72],
      ] as [string, number, number, number][]
    ).map(([name, width, height, ppi]) =>
      item('artboards', 'Artboard & Device Presets', name, ['size'], { width, height, ppi }),
    ),
  ),

  // -------------------------------------------------------- new documents
  set(
    'new-documents',
    'New Document Presets',
    'Document creation specs (§1)',
    (
      [
        ['Photo 3000×2000', 3000, 2000, 300, 'rgb', 'white'],
        ['Print A4 CMYK', 2480, 3508, 300, 'cmyk', 'white'],
        ['Web Banner 1600×900', 1600, 900, 72, 'rgb', 'transparent'],
        ['Icon 1024', 1024, 1024, 72, 'rgb', 'transparent'],
        ['Grayscale Scan A4', 2480, 3508, 300, 'grayscale', 'white'],
        ['Poster A2', 4961, 7016, 300, 'cmyk', 'white'],
      ] as [string, number, number, number, string, string][]
    ).map(([name, width, height, ppi, mode, background]) =>
      item('new-documents', 'New Document Presets', name, ['document'], {
        width,
        height,
        ppi,
        mode,
        background,
      }),
    ),
  ),
];

export const BUILTIN_PRESET_ITEMS: PresetContentItem[] = BUILTIN_PRESET_SETS.flatMap(
  (s) => s.items,
);

export function presetCatalogueSummary(): {
  types: { type: PresetContentType; sets: number; items: number }[];
  totalSets: number;
  totalItems: number;
} {
  const types = PRESET_CONTENT_TYPES.map((type) => ({
    type,
    sets: BUILTIN_PRESET_SETS.filter((s) => s.type === type).length,
    items: BUILTIN_PRESET_ITEMS.filter((i) => i.type === type).length,
  }));
  return { types, totalSets: BUILTIN_PRESET_SETS.length, totalItems: BUILTIN_PRESET_ITEMS.length };
}

// ------------------------------------------------------------ user state

export interface UserPresetItem extends PresetContentItem {
  builtin?: false;
}

export interface PresetContentState {
  version: 1;
  /** folder names per type, in display order */
  groups: Partial<Record<PresetContentType, string[]>>;
  /** user items in display order (drag reorder rewrites this array) */
  items: UserPresetItem[];
  thumbnailSize: ThumbnailSize;
}

export type ThumbnailSize = 'small' | 'medium' | 'large' | 'list';
export const THUMBNAIL_SIZES: Record<ThumbnailSize, { width: number; height: number }> = {
  small: { width: 32, height: 32 },
  medium: { width: 56, height: 56 },
  large: { width: 96, height: 96 },
  list: { width: 24, height: 24 },
};

const MAX_ITEMS = 2000;
const MAX_GROUPS = 100;

function cleanName(raw: unknown, fallback = ''): string {
  return typeof raw === 'string' ? raw.trim().slice(0, 200) : fallback;
}

export function normalizePresetContentState(raw: unknown): PresetContentState {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const groups: PresetContentState['groups'] = {};
  const rawGroups = (
    input.groups && typeof input.groups === 'object' ? input.groups : {}
  ) as Record<string, unknown>;
  for (const type of PRESET_CONTENT_TYPES) {
    const list = Array.isArray(rawGroups[type]) ? rawGroups[type] : [];
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const g of list.slice(0, MAX_GROUPS)) {
      const name = cleanName(g);
      if (name && !seen.has(name)) {
        seen.add(name);
        cleaned.push(name);
      }
    }
    if (cleaned.length) groups[type] = cleaned;
  }
  const items: UserPresetItem[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const rawItems = Array.isArray(input.items) ? input.items : [];
  for (const rawItem of rawItems.slice(0, MAX_ITEMS)) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const r = rawItem as Record<string, unknown>;
    const type = PRESET_CONTENT_TYPES.includes(r.type as PresetContentType)
      ? (r.type as PresetContentType)
      : null;
    const name = cleanName(r.name);
    if (!type || !name) continue;
    const nameKey = `${type}:${name.toLowerCase()}`;
    if (seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);
    let id = cleanName(r.id) || `${type}:user:${slug(name)}`;
    if (seenIds.has(id)) id = `${id}-${items.length + 1}`;
    seenIds.add(id);
    const group = cleanName(r.group, 'Ungrouped') || 'Ungrouped';
    if (group !== 'Ungrouped' && !(groups[type] ?? []).includes(group)) {
      groups[type] = [...(groups[type] ?? []), group].slice(0, MAX_GROUPS);
    }
    items.push({
      id,
      type,
      name,
      group,
      tags: Array.isArray(r.tags)
        ? r.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.slice(0, 64))
            .slice(0, 20)
        : [],
      data:
        r.data && typeof r.data === 'object' && !Array.isArray(r.data)
          ? (r.data as Record<string, unknown>)
          : {},
    });
  }
  const thumbnailSize = (Object.keys(THUMBNAIL_SIZES) as ThumbnailSize[]).includes(
    input.thumbnailSize as ThumbnailSize,
  )
    ? (input.thumbnailSize as ThumbnailSize)
    : 'medium';
  return { version: 1, groups, items, thumbnailSize };
}

export type PresetContentOp =
  | { action: 'add'; item: Partial<PresetContentItem> & { type: PresetContentType; name: string } }
  | { action: 'rename'; id: string; newName: string }
  | { action: 'delete'; id: string }
  | { action: 'duplicate'; id: string }
  | { action: 'create-group'; type: PresetContentType; group: string }
  | { action: 'rename-group'; type: PresetContentType; group: string; newName: string }
  | { action: 'delete-group'; type: PresetContentType; group: string }
  | { action: 'move'; id: string; group?: string; index?: number }
  | { action: 'load-set'; setId: string; mode: 'append' | 'replace' }
  | { action: 'reset-type'; type: PresetContentType }
  | { action: 'set-thumbnail-size'; size: ThumbnailSize };

function uniqueName(state: PresetContentState, type: PresetContentType, base: string): string {
  const taken = new Set(
    state.items.filter((i) => i.type === type).map((i) => i.name.toLowerCase()),
  );
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Preset Manager operations over the user library (§32): groups/
 * folders, drag reorder (move to group+index), load/append/replace a
 * built-in set into the user library, reset a type to built-ins. */
export function presetContentOp(
  rawState: PresetContentState,
  op: PresetContentOp,
): PresetContentState {
  const state = normalizePresetContentState(rawState);
  switch (op.action) {
    case 'add': {
      const name = uniqueName(state, op.item.type, cleanName(op.item.name, 'Untitled preset'));
      state.items.push({
        id: `${op.item.type}:user:${slug(name)}-${state.items.length + 1}`,
        type: op.item.type,
        name,
        group: cleanName(op.item.group, 'Ungrouped') || 'Ungrouped',
        tags: op.item.tags ?? [],
        data: op.item.data ?? {},
      });
      break;
    }
    case 'rename': {
      const found = state.items.find((i) => i.id === op.id);
      if (!found) throw new Error(`Unknown preset ${op.id}`);
      const newName = cleanName(op.newName);
      if (!newName) throw new Error('Preset rename needs a new name');
      if (
        state.items.some(
          (i) =>
            i !== found && i.type === found.type && i.name.toLowerCase() === newName.toLowerCase(),
        )
      )
        throw new Error(`Preset ${newName} already exists`);
      found.name = newName;
      break;
    }
    case 'delete':
      state.items = state.items.filter((i) => i.id !== op.id);
      break;
    case 'duplicate': {
      const found = state.items.find((i) => i.id === op.id);
      if (!found) throw new Error(`Unknown preset ${op.id}`);
      const name = uniqueName(state, found.type, `${found.name} copy`);
      state.items.push({
        ...structuredClone(found),
        id: `${found.type}:user:${slug(name)}-${state.items.length + 1}`,
        name,
      });
      break;
    }
    case 'create-group': {
      const group = cleanName(op.group);
      if (!group) throw new Error('Group needs a name');
      const list = state.groups[op.type] ?? [];
      if (!list.includes(group)) state.groups[op.type] = [...list, group].slice(0, MAX_GROUPS);
      break;
    }
    case 'rename-group': {
      const newName = cleanName(op.newName);
      if (!newName) throw new Error('Group rename needs a new name');
      state.groups[op.type] = (state.groups[op.type] ?? []).map((g) =>
        g === op.group ? newName : g,
      );
      for (const i of state.items)
        if (i.type === op.type && i.group === op.group) i.group = newName;
      break;
    }
    case 'delete-group':
      state.groups[op.type] = (state.groups[op.type] ?? []).filter((g) => g !== op.group);
      for (const i of state.items)
        if (i.type === op.type && i.group === op.group) i.group = 'Ungrouped';
      break;
    case 'move': {
      const at = state.items.findIndex((i) => i.id === op.id);
      if (at < 0) throw new Error(`Unknown preset ${op.id}`);
      const [moved] = state.items.splice(at, 1);
      if (op.group) moved.group = cleanName(op.group, moved.group);
      const sameType = state.items.filter((i) => i.type === moved.type);
      const wanted = Math.max(0, Math.min(op.index ?? sameType.length, sameType.length));
      if (wanted >= sameType.length) state.items.push(moved);
      else state.items.splice(state.items.indexOf(sameType[wanted]), 0, moved);
      break;
    }
    case 'load-set': {
      const found = BUILTIN_PRESET_SETS.find((s) => s.id === op.setId);
      if (!found) throw new Error(`Unknown preset set ${op.setId}`);
      if (op.mode === 'replace') state.items = state.items.filter((i) => i.type !== found.type);
      for (const builtin of found.items) {
        const name = uniqueName(state, found.type, builtin.name);
        state.items.push({
          id: `${found.type}:user:${slug(name)}-${state.items.length + 1}`,
          type: found.type,
          name,
          group: found.name,
          tags: [...builtin.tags],
          data: structuredClone(builtin.data),
        });
      }
      break;
    }
    case 'reset-type':
      state.items = state.items.filter((i) => i.type !== op.type);
      delete state.groups[op.type];
      break;
    case 'set-thumbnail-size':
      state.thumbnailSize = op.size;
      break;
  }
  return normalizePresetContentState(state);
}

// ---------------------------------------------------------------- search

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface PresetSearchHit extends PresetContentItem {
  source: 'builtin' | 'user';
}

/** Search across every preset type and panel: name, group, type and
 * tags, diacritics-folded, name matches first. */
export function searchPresets(
  query: string,
  options: {
    type?: PresetContentType | undefined;
    userItems?: PresetContentItem[] | undefined;
    includeBuiltin?: boolean | undefined;
    limit?: number | undefined;
  } = {},
): PresetSearchHit[] {
  const q = fold(query.trim());
  const pool: PresetSearchHit[] = [
    ...(options.includeBuiltin === false
      ? []
      : BUILTIN_PRESET_ITEMS.map((i) => ({ ...i, source: 'builtin' as const }))),
    ...(options.userItems ?? []).map((i) => ({ ...i, source: 'user' as const })),
  ].filter((i) => !options.type || i.type === options.type);
  if (!q) return pool.slice(0, options.limit ?? 200);
  const scored = pool
    .map((hit) => {
      const name = fold(hit.name);
      const haystack = fold(`${hit.name} ${hit.group} ${hit.type} ${hit.tags.join(' ')}`);
      const score = name.startsWith(q) ? 0 : name.includes(q) ? 1 : haystack.includes(q) ? 2 : -1;
      return { hit, score };
    })
    .filter((s) => s.score >= 0)
    .sort((a, b) => a.score - b.score || a.hit.name.localeCompare(b.hit.name));
  return scored.slice(0, options.limit ?? 200).map((s) => s.hit);
}

// ------------------------------------------------------------- thumbnail

export interface PresetThumbnail {
  width: number;
  height: number;
  kind: 'color' | 'gradient' | 'svg' | 'text';
  css?: string;
  svgPath?: string;
  label: string;
}

/** Thumbnail descriptor at the chosen size: swatches render as a
 * colour chip, gradients/skies as a CSS gradient, shapes/contours/
 * brushes as an SVG path, everything else as a labelled tile. */
export function presetThumbnail(
  preset: PresetContentItem,
  size: ThumbnailSize = 'medium',
): PresetThumbnail {
  const { width, height } = THUMBNAIL_SIZES[size] ?? THUMBNAIL_SIZES.medium;
  const data = preset.data;
  if (preset.type === 'swatches' && typeof data.hex === 'string')
    return { width, height, kind: 'color', css: data.hex, label: preset.name };
  if ((preset.type === 'gradients' || preset.type === 'skies') && Array.isArray(data.stops)) {
    const stops = (data.stops as { offset: number; color: string }[])
      .map((s) => `${s.color} ${s.offset}%`)
      .join(', ');
    return {
      width,
      height,
      kind: 'gradient',
      css: `linear-gradient(90deg, ${stops})`,
      label: preset.name,
    };
  }
  if (preset.type === 'shapes' && typeof data.path === 'string')
    return { width, height, kind: 'svg', svgPath: data.path, label: preset.name };
  if (preset.type === 'contours' && Array.isArray(data.points)) {
    const pts = data.points as [number, number][];
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${100 - y}`).join(' ');
    return { width, height, kind: 'svg', svgPath: d, label: preset.name };
  }
  if (preset.type === 'patterns' && Array.isArray(data.colors)) {
    const [a, b] = data.colors as string[];
    return {
      width,
      height,
      kind: 'gradient',
      css: `repeating-conic-gradient(${a} 0% 25%, ${b} 0% 50%) 0 0 / 16px 16px`,
      label: preset.name,
    };
  }
  if (preset.type === 'brushes') {
    const hardness = typeof data.hardness === 'number' ? data.hardness : 50;
    return {
      width,
      height,
      kind: 'gradient',
      css: `radial-gradient(circle, rgba(0,0,0,0.85) ${hardness / 2}%, transparent 70%)`,
      label: preset.name,
    };
  }
  return { width, height, kind: 'text', label: preset.name };
}

// ---------------------------------------------------------- export/import

export const PRESET_FILE_FORMAT = 'dockflow-image-presets';
const FILE_EXTENSIONS: Record<PresetContentType, string> = {
  brushes: 'abr',
  swatches: 'aco',
  gradients: 'grd',
  patterns: 'pat',
  styles: 'asl',
  shapes: 'csh',
  tools: 'tpl',
  actions: 'atn',
  workspaces: 'psw',
  contours: 'shc',
  'colour-lookup': 'cube',
  'camera-raw': 'xmp',
  skies: 'sky',
  artboards: 'artboard',
  'new-documents': 'docpreset',
};

/**
 * Export user presets (one type, or all) as a versioned JSON file.
 * The filename carries the Photoshop extension for the type; the
 * content is the Dockflow container — Adobe-binary preset files are
 * status-only (§26), stated in the file itself.
 */
export function exportPresetFile(
  state: PresetContentState,
  type?: PresetContentType | undefined,
): { filename: string; mime: string; content: string; count: number } {
  const normalized = normalizePresetContentState(state);
  const items = normalized.items.filter((i) => !type || i.type === type);
  const payload = {
    format: PRESET_FILE_FORMAT,
    version: 1,
    note: 'Dockflow preset container (JSON). Adobe-binary preset formats are status-only.',
    exportedAt: new Date().toISOString(),
    type: type ?? 'all',
    groups: type ? { [type]: normalized.groups[type] ?? [] } : normalized.groups,
    items,
  };
  return {
    filename: type
      ? `dockflow-${type}.${FILE_EXTENSIONS[type]}.json`
      : 'dockflow-image-presets.json',
    mime: 'application/json',
    content: JSON.stringify(payload, null, 2),
    count: items.length,
  };
}

export function importPresetFile(
  rawState: PresetContentState,
  content: string,
  mode: 'append' | 'replace' = 'append',
): { state: PresetContentState; added: number; renamed: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Preset file is not valid JSON (Adobe-binary presets are status-only)');
  }
  const payload = parsed as Record<string, unknown>;
  if (payload.format !== PRESET_FILE_FORMAT || !Array.isArray(payload.items))
    throw new Error(`Not a ${PRESET_FILE_FORMAT} file`);
  const incoming = normalizePresetContentState({
    groups: payload.groups,
    items: payload.items,
  });
  const state = normalizePresetContentState(rawState);
  if (mode === 'replace') {
    const types = new Set(incoming.items.map((i) => i.type));
    state.items = state.items.filter((i) => !types.has(i.type));
  }
  const renamed: string[] = [];
  let added = 0;
  for (const preset of incoming.items) {
    const name = uniqueName(state, preset.type, preset.name);
    if (name !== preset.name) renamed.push(`${preset.name} → ${name}`);
    state.items.push({
      ...preset,
      name,
      id: `${preset.type}:user:${slug(name)}-${state.items.length + 1}`,
    });
    added++;
  }
  for (const type of PRESET_CONTENT_TYPES) {
    const extra = (incoming.groups[type] ?? []).filter(
      (g) => !(state.groups[type] ?? []).includes(g),
    );
    if (extra.length) state.groups[type] = [...(state.groups[type] ?? []), ...extra];
  }
  return { state: normalizePresetContentState(state), added, renamed };
}

// -------------------------------------------------------------- apply plan

const APPLY_ACTIONS: Record<PresetContentType, string> = {
  brushes: 'set-brush-options',
  swatches: 'set-foreground-colour',
  gradients: 'set-gradient-tool',
  patterns: 'set-pattern-fill',
  styles: 'apply-layer-style',
  shapes: 'add-shape-layer',
  tools: 'activate-tool-preset',
  actions: 'play-action',
  workspaces: 'set-active-workspace',
  contours: 'set-effect-contour',
  'colour-lookup': 'apply-colour-lookup',
  'camera-raw': 'apply-raw-preset',
  skies: 'replace-sky',
  artboards: 'create-artboard',
  'new-documents': 'create-document',
};

/** What applying a preset does, in terms of the existing engines. */
export function presetApplyPlan(preset: PresetContentItem): {
  type: PresetContentType;
  action: string;
  summary: string;
  payload: Record<string, unknown>;
} {
  return {
    type: preset.type,
    action: APPLY_ACTIONS[preset.type],
    summary: `${APPLY_ACTIONS[preset.type]}: ${preset.name}`,
    payload: structuredClone(preset.data),
  };
}

// ------------------------------------------------------- sample content

export interface SampleImage {
  id: string;
  name: string;
  width: number;
  height: number;
  kind: 'landscape' | 'colour-chart' | 'portrait' | 'transparency' | 'type' | 'night';
  description: string;
  tags: string[];
}

export const SAMPLE_IMAGES: SampleImage[] = [
  {
    id: 'sample-landscape',
    name: 'Sample Landscape',
    width: 1600,
    height: 1000,
    kind: 'landscape',
    description: 'Procedural sunset landscape for adjustments, sky replacement and gradients',
    tags: ['photo', 'sky', 'gradient'],
  },
  {
    id: 'sample-colour-chart',
    name: 'Colour Chart',
    width: 1200,
    height: 900,
    kind: 'colour-chart',
    description: '24-patch colour chart for proofing, colour lookup and white balance',
    tags: ['colour', 'proof', 'lut'],
  },
  {
    id: 'sample-portrait',
    name: 'Sample Portrait',
    width: 1000,
    height: 1250,
    kind: 'portrait',
    description: 'Silhouette portrait for retouch, masking and skin-tone work',
    tags: ['portrait', 'retouch', 'mask'],
  },
  {
    id: 'sample-transparency',
    name: 'Transparency Test',
    width: 1000,
    height: 1000,
    kind: 'transparency',
    description: 'Checkerboard with alpha shapes for export and compositing checks',
    tags: ['alpha', 'export'],
  },
  {
    id: 'sample-type',
    name: 'Type Specimen',
    width: 1600,
    height: 900,
    kind: 'type',
    description: 'Type specimen with Slovak and Czech diacritics (ľščťžýáíé)',
    tags: ['type', 'diacritics'],
  },
  {
    id: 'sample-night',
    name: 'Night Sky',
    width: 1600,
    height: 1000,
    kind: 'night',
    description: 'Star field for noise reduction, HDR and sky work',
    tags: ['night', 'noise'],
  },
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Procedural SVG for a sample image; the server rasterises it with
 * sharp into a real document. Deterministic (seeded stars). */
export function sampleSvg(sample: SampleImage): string {
  const { width: w, height: h } = sample;
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
  switch (sample.kind) {
    case 'landscape':
      return `${head}<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1055"/><stop offset="0.55" stop-color="#7597de"/><stop offset="0.8" stop-color="#f28c4b"/><stop offset="1" stop-color="#ffd194"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#sky)"/><circle cx="${w * 0.72}" cy="${h * 0.62}" r="${h * 0.11}" fill="#fff3b0"/><polygon points="0,${h} ${w * 0.3},${h * 0.55} ${w * 0.55},${h}" fill="#34495e"/><polygon points="${w * 0.35},${h} ${w * 0.68},${h * 0.48} ${w},${h}" fill="#22303f"/><rect y="${h * 0.88}" width="${w}" height="${h * 0.12}" fill="#16222e"/></svg>`;
    case 'colour-chart': {
      const colours = [
        '#735244',
        '#c29682',
        '#627a9d',
        '#576c43',
        '#8580b1',
        '#67bdaa',
        '#d67e2c',
        '#505fa6',
        '#c15a63',
        '#5e3c6c',
        '#9dbc40',
        '#e0a32e',
        '#383d96',
        '#469449',
        '#af363c',
        '#e7c71f',
        '#bb5695',
        '#0885a1',
        '#f3f3f2',
        '#c8c8c8',
        '#a0a0a0',
        '#787878',
        '#555555',
        '#343434',
      ];
      const cells = colours
        .map((c, i) => {
          const x = (i % 6) * (w / 6);
          const y = Math.floor(i / 6) * (h / 4);
          return `<rect x="${x + 8}" y="${y + 8}" width="${w / 6 - 16}" height="${h / 4 - 16}" fill="${c}"/>`;
        })
        .join('');
      return `${head}<rect width="${w}" height="${h}" fill="#222222"/>${cells}</svg>`;
    }
    case 'portrait':
      return `${head}<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9c7b8"/><stop offset="1" stop-color="#8a6f5c"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#bg)"/><circle cx="${w / 2}" cy="${h * 0.38}" r="${w * 0.2}" fill="#c68642"/><path d="M ${w * 0.18} ${h} C ${w * 0.22} ${h * 0.68} ${w * 0.38} ${h * 0.6} ${w / 2} ${h * 0.6} C ${w * 0.62} ${h * 0.6} ${w * 0.78} ${h * 0.68} ${w * 0.82} ${h} Z" fill="#4a3b52"/><circle cx="${w * 0.44}" cy="${h * 0.36}" r="${w * 0.018}" fill="#2b2118"/><circle cx="${w * 0.56}" cy="${h * 0.36}" r="${w * 0.018}" fill="#2b2118"/><path d="M ${w * 0.44} ${h * 0.47} Q ${w / 2} ${h * 0.51} ${w * 0.56} ${h * 0.47}" stroke="#8a4b3a" stroke-width="${w * 0.012}" fill="none" stroke-linecap="round"/></svg>`;
    case 'transparency': {
      let cells = '';
      const step = w / 10;
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < 10; x++)
          if ((x + y) % 2 === 0)
            cells += `<rect x="${x * step}" y="${y * step}" width="${step}" height="${step}" fill="#c8c8c8"/>`;
      return `${head}<rect width="${w}" height="${h}" fill="#ffffff"/>${cells}<circle cx="${w * 0.35}" cy="${h * 0.4}" r="${w * 0.2}" fill="#e74c3c" fill-opacity="0.75"/><rect x="${w * 0.5}" y="${h * 0.5}" width="${w * 0.35}" height="${h * 0.3}" fill="#2471a3" fill-opacity="0.6"/></svg>`;
    }
    case 'type':
      return `${head}<rect width="${w}" height="${h}" fill="#fdfdf8"/><text x="80" y="220" font-family="sans-serif" font-size="150" font-weight="bold" fill="#1a1a2e">Aa Ee Gg Qq</text><text x="80" y="400" font-family="sans-serif" font-size="90" fill="#333333">ľščťžýáíé ĽŠČŤŽÝÁÍÉ</text><text x="80" y="540" font-family="serif" font-size="72" fill="#555555">Příliš žluťoučký kůň</text><text x="80" y="680" font-family="sans-serif" font-size="48" fill="#777777">${esc(sample.description)}</text></svg>`;
    case 'night': {
      let stars = '';
      let seed = 42;
      const rand = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      for (let i = 0; i < 400; i++)
        stars += `<circle cx="${(rand() * w).toFixed(1)}" cy="${(rand() * h * 0.85).toFixed(1)}" r="${(rand() * 2 + 0.6).toFixed(1)}" fill="#ffffff" fill-opacity="${(0.4 + rand() * 0.6).toFixed(2)}"/>`;
      return `${head}<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050510"/><stop offset="1" stop-color="#1b2a4a"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#n)"/>${stars}<circle cx="${w * 0.8}" cy="${h * 0.2}" r="${h * 0.07}" fill="#f5f3ce"/><polygon points="0,${h} ${w * 0.4},${h * 0.72} ${w * 0.7},${h} ${w},${h * 0.8} ${w},${h}" fill="#0a0f1e"/></svg>`;
    }
  }
}

export interface Tutorial {
  id: string;
  title: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  sampleId: string | null;
  steps: string[];
  /** in-app steps are available; downloadable tutorial files are not bundled */
  fileStatus: 'in-app' | 'not-bundled';
}

export const TUTORIALS: Tutorial[] = [
  {
    id: 'tut-first-edit',
    title: 'Your first edit: crop, adjust, export',
    level: 'beginner',
    sampleId: 'sample-landscape',
    steps: [
      'Open the Sample Landscape',
      'Crop to 16:9 with the Crop tool preset',
      'Add a Curves adjustment layer and lift the shadows',
      'Export As JPEG at quality 82',
    ],
    fileStatus: 'in-app',
  },
  {
    id: 'tut-masking',
    title: 'Masking a portrait',
    level: 'intermediate',
    sampleId: 'sample-portrait',
    steps: [
      'Open the Sample Portrait',
      'Select Subject, then refine in Select and Mask',
      'Add a layer mask from the selection',
      'Paint on the mask with a soft brush to clean edges',
    ],
    fileStatus: 'in-app',
  },
  {
    id: 'tut-colour-grade',
    title: 'Colour grading with lookup presets',
    level: 'intermediate',
    sampleId: 'sample-colour-chart',
    steps: [
      'Open the Colour Chart',
      'Apply the Warm Film colour lookup preset',
      'Compare with Cool Shade and Mono Contrast',
      'Check the histogram and gamut warning',
    ],
    fileStatus: 'in-app',
  },
  {
    id: 'tut-actions-batch',
    title: 'Actions and batch export',
    level: 'advanced',
    sampleId: null,
    steps: [
      'Record the Web Resize 1600 action on a document',
      'Run it through Batch Process on a folder',
      'Export the action set as a preset file',
    ],
    fileStatus: 'in-app',
  },
];
