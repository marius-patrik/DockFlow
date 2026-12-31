import type { BrushAsset } from './brush-assets';
import { defaultPaintBrush } from './paint';
import { defaultSculptBrush } from './sculpt';

/** Built-in starter assets shipped with every scene's shelf —
 * read-only presets the user can apply or duplicate by saving. */
export function builtinBrushAssets(): BrushAsset[] {
  const sculpt = defaultSculptBrush();
  const paint = defaultPaintBrush();
  return [
    {
      id: 'builtin:clay-buildup',
      name: 'Clay Buildup',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'clayStrips', radius: 0.4, strength: 0.7, spacing: 0.05 },
    },
    {
      id: 'builtin:crease-sharp',
      name: 'Crease Sharp',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'crease', radius: 0.25, strength: 0.8, falloff: 'sharp' },
    },
    {
      id: 'builtin:smooth-relax',
      name: 'Smooth Relax',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'slideRelax', radius: 0.6, strength: 0.5 },
    },
    {
      id: 'builtin:mask-soft',
      name: 'Mask Soft',
      mode: 'sculpt',
      sculptBrush: { ...sculpt, type: 'mask', radius: 0.5, strength: 0.4, falloff: 'root' },
    },
    {
      id: 'builtin:textured-draw',
      name: 'Textured Draw',
      mode: 'sculpt',
      sculptBrush: {
        ...sculpt,
        type: 'draw',
        radius: 0.5,
        strength: 0.6,
        texture: {
          kind: 'noise',
          mapping: '3d',
          scale: 6,
          rotation: 0,
          offset: [0, 0],
          strength: 0.85,
          invert: false,
        },
      },
    },
    {
      id: 'builtin:vertex-soft',
      name: 'Vertex Soft',
      mode: 'vertex',
      paintBrush: { ...paint, mode: 'vertex', radius: 0.5, strength: 0.4 },
    },
    {
      id: 'builtin:weight-gradient',
      name: 'Weight Gradient',
      mode: 'weight',
      paintBrush: { ...paint, mode: 'weight', tool: 'gradient', radius: 0.8, strength: 1 },
    },
  ];
}
