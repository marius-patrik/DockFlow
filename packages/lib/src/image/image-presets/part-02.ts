/** Part 2 of 4 — split from ../image-presets.ts; entry re-exports all parts. */
import {
  brush,
  gradient,
  item,
  type PresetSet,
  set,
  slug,
  swatches,
} from '@dockflow/lib/image/image-presets/part-01';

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
