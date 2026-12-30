import type { BlenderEditorType } from '../scene-types';

export const BUILTIN_LAYOUTS: [
  string,
  string,
  [BlenderEditorType, number, number, number, number][],
][] = [
  [
    'layout',
    'Layout',
    [
      ['viewport3d', 0, 0, 0.78, 0.92],
      ['outliner', 0.78, 0, 0.22, 0.4],
      ['properties', 0.78, 0.4, 0.22, 0.52],
      ['timeline', 0, 0.92, 1, 0.08],
    ],
  ],
  [
    'modelling',
    'Modelling',
    [
      ['viewport3d', 0, 0, 0.78, 1],
      ['outliner', 0.78, 0, 0.22, 0.4],
      ['properties', 0.78, 0.4, 0.22, 0.6],
    ],
  ],
  [
    'sculpting',
    'Sculpting',
    [
      ['viewport3d', 0, 0, 0.8, 1],
      ['properties', 0.8, 0, 0.2, 1],
    ],
  ],
  [
    'uv-editing',
    'UV Editing',
    [
      ['uv', 0, 0, 0.5, 1],
      ['viewport3d', 0.5, 0, 0.5, 1],
    ],
  ],
  [
    'texture-paint',
    'Texture Paint',
    [
      ['image', 0, 0, 0.5, 1],
      ['viewport3d', 0.5, 0, 0.5, 1],
    ],
  ],
  [
    'shading',
    'Shading',
    [
      ['viewport3d', 0, 0, 1, 0.55],
      ['shader', 0, 0.55, 0.78, 0.45],
      ['properties', 0.78, 0.55, 0.22, 0.45],
    ],
  ],
  [
    'animation',
    'Animation',
    [
      ['viewport3d', 0, 0, 0.7, 0.7],
      ['outliner', 0.7, 0, 0.3, 0.7],
      ['dopeSheet', 0, 0.7, 1, 0.3],
    ],
  ],
  [
    'rendering',
    'Rendering',
    [
      ['image', 0, 0, 0.78, 1],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'compositing',
    'Compositing',
    [
      ['compositor', 0, 0, 0.78, 0.7],
      ['image', 0, 0.7, 0.78, 0.3],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'geometry-nodes',
    'Geometry Nodes',
    [
      ['viewport3d', 0, 0, 1, 0.5],
      ['geometryNode', 0, 0.5, 0.78, 0.5],
      ['spreadsheet', 0.78, 0.5, 0.22, 0.5],
    ],
  ],
  [
    'scripting',
    'Scripting',
    [
      ['text', 0, 0, 0.5, 0.7],
      ['console', 0.5, 0, 0.5, 0.7],
      ['info', 0, 0.7, 1, 0.3],
    ],
  ],
  [
    '2d-animation',
    '2D Animation',
    [
      ['viewport3d', 0, 0, 0.78, 0.85],
      ['outliner', 0.78, 0, 0.22, 0.85],
      ['dopeSheet', 0, 0.85, 1, 0.15],
    ],
  ],
  [
    'motion-tracking',
    'Motion Tracking',
    [
      ['movieClip', 0, 0, 0.78, 0.85],
      ['properties', 0.78, 0, 0.22, 0.85],
      ['graph', 0, 0.85, 1, 0.15],
    ],
  ],
  [
    'masking',
    'Masking',
    [
      ['movieClip', 0, 0, 0.78, 1],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'video-editing',
    'Video Editing',
    [
      ['sequencer', 0, 0, 1, 0.6],
      ['image', 0, 0.6, 0.6, 0.4],
      ['properties', 0.6, 0.6, 0.4, 0.4],
    ],
  ],
];

export const HEX = /^#[0-9a-fA-F]{6}$/;

/** Stock Blender UI font size (px). */
export const BLENDER_DEFAULT_FONT_SIZE_PX = 11;
