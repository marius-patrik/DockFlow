import { defaultBrushTexture } from '../default-brush-texture';
import type { PaintBrush } from './paint-types';

export function defaultPaintBrush(): PaintBrush {
  return {
    mode: 'vertex',
    tool: 'draw',
    radius: 0.5,
    strength: 0.8,
    falloff: 'smooth',
    spacing: 0.1,
    symmetry: [false, false, false],
    radialCount: 1,
    radialAxis: 1,
    tileOffsets: [0, 0, 0],
    color: [0.8, 0.2, 0.2],
    color2: [0.2, 0.3, 0.9],
    blend: 'mix',
    weight: 1,
    weight2: 0,
    group: 'Group',
    autoNormalize: false,
    gradientAxis: 1,
    texture: defaultBrushTexture(),
  };
}
