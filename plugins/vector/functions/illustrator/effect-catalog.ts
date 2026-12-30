import { defaultThreeDParams } from './default-three-d-params';
import { type LiveEffect, type LiveEffectKind, newId } from './model';

/** Live-effect catalogue + defaults (parity §17 menu structure). */

export const EFFECT_LABELS: Record<LiveEffectKind, string> = {
  warp: 'Warp',
  'pucker-bloat': 'Pucker & Bloat',
  roughen: 'Roughen',
  tweak: 'Tweak',
  twist: 'Twist',
  zigzag: 'Zig Zag',
  transform: 'Transform',
  'free-distort': 'Free Distort',
  'convert-to-shape': 'Convert to Shape',
  'round-corners': 'Round Corners',
  'offset-path': 'Offset Path',
  'outline-object': 'Outline Object',
  'outline-stroke': 'Outline Stroke',
  'crop-marks': 'Crop Marks',
  'drop-shadow': 'Drop Shadow',
  'inner-glow': 'Inner Glow',
  'outer-glow': 'Outer Glow',
  feather: 'Feather',
  scribble: 'Scribble',
  'add-arrowheads': 'Add Arrowheads',
  'puppet-warp': 'Puppet Warp',
  rasterize: 'Rasterize',
  'svg-filter': 'SVG Filter',
  '3d-extrude': '3D Extrude & Bevel',
  '3d-revolve': '3D Revolve',
  '3d-inflate': '3D Inflate',
  '3d-rotate': '3D Rotate',
};

/** Effect menu catalogue: group label → effect kinds in menu order. */
export const EFFECT_CATALOG: { group: string; kinds: LiveEffectKind[] }[] = [
  {
    group: 'Distort & Transform',
    kinds: ['free-distort', 'pucker-bloat', 'roughen', 'transform', 'tweak', 'twist', 'zigzag'],
  },
  { group: 'Warp', kinds: ['warp'] },
  { group: 'Convert to Shape', kinds: ['convert-to-shape'] },
  { group: 'Crop Marks', kinds: ['crop-marks'] },
  { group: 'Path', kinds: ['offset-path', 'outline-object', 'outline-stroke'] },
  {
    group: 'Stylize',
    kinds: [
      'add-arrowheads',
      'drop-shadow',
      'feather',
      'inner-glow',
      'outer-glow',
      'round-corners',
      'scribble',
    ],
  },
  { group: 'Puppet Warp', kinds: ['puppet-warp'] },
  { group: 'Rasterize', kinds: ['rasterize'] },
  { group: 'SVG Filters', kinds: ['svg-filter'] },
  { group: '3D and Materials', kinds: ['3d-inflate', '3d-revolve', '3d-extrude', '3d-rotate'] },
];

export function defaultEffect(kind: LiveEffectKind): LiveEffect {
  const base = { id: newId('effect'), visible: true };
  switch (kind) {
    case 'warp':
      return { ...base, kind, style: 'arc', bend: 50, horizontal: 0, vertical: 0 };
    case 'pucker-bloat':
      return { ...base, kind, amount: 50 };
    case 'roughen':
      return { ...base, kind, size: 5, detail: 8, points: 'corner', seed: 7 };
    case 'tweak':
      return { ...base, kind, horizontal: 10, vertical: 10, seed: 7 };
    case 'twist':
      return { ...base, kind, angle: 60 };
    case 'zigzag':
      return { ...base, kind, size: 10, ridges: 4, points: 'corner' };
    case 'transform':
      return {
        ...base,
        kind,
        copies: 3,
        moveX: 24,
        moveY: 0,
        scaleX: 100,
        scaleY: 100,
        rotate: 0,
        reflectX: false,
        reflectY: false,
        random: false,
        seed: 7,
      };
    case 'free-distort':
      return {
        ...base,
        kind,
        corners: [
          { x: 0.1, y: 0 },
          { x: 0.9, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
      };
    case 'convert-to-shape':
      return {
        ...base,
        kind,
        shape: 'ellipse',
        mode: 'relative',
        width: 0,
        height: 0,
        radius: 12,
      };
    case 'round-corners':
      return { ...base, kind, radius: 18 };
    case 'offset-path':
      return { ...base, kind, offset: 10, join: 'round' };
    case 'crop-marks':
      return { ...base, kind, offset: 12, length: 24 };
    case 'drop-shadow':
      return {
        ...base,
        kind,
        opacity: 0.75,
        offsetX: 7,
        offsetY: 7,
        blur: 5,
        color: '#000000',
        blendMode: 'multiply',
      };
    case 'inner-glow':
    case 'outer-glow':
      return { ...base, kind, opacity: 0.75, blur: 8, color: '#ffd43b' };
    case 'feather':
      return { ...base, kind, radius: 10 };
    case 'scribble':
      return {
        ...base,
        kind,
        angle: 30,
        overlap: 0,
        variation: 20,
        strokeWidth: 1.5,
        curviness: 20,
        spacing: 8,
        seed: 7,
      };
    case 'add-arrowheads':
      return { ...base, kind, start: 'none', end: 'triangle', scale: 100 };
    case 'puppet-warp':
      return {
        ...base,
        kind,
        pins: [{ from: { x: 0.5, y: 0.5 }, to: { x: 0.5, y: 0.5 } }],
        density: 'normal',
        expansion: 0,
        showMesh: true,
      };
    case 'rasterize':
      return {
        ...base,
        kind,
        colorModel: 'rgb',
        resolution: 300,
        background: 'transparent',
        antiAlias: 'art-optimized',
      };
    case 'svg-filter':
      return { ...base, kind, name: 'AI Gaussian Blur 4' };
    case '3d-extrude':
    case '3d-revolve':
    case '3d-inflate':
    case '3d-rotate':
      return { ...base, kind, ...defaultThreeDParams() };
    default:
      return { ...base, kind } as LiveEffect;
  }
}

/** Deterministic PRNG so seeded effects render identically everywhere. */
