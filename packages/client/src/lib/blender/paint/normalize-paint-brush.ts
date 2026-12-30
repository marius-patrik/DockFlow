import { normalizeBrushTexture } from '../normalize-brush-texture';
import type { Vec3 } from '../scene-types';
import { clampColor } from './clamp-color';
import { defaultPaintBrush } from './default-paint-brush';
import { clamp, PAINT_BLEND_MODES, PAINT_TOOLS, type PaintBrush } from './paint-types';

export function normalizePaintBrush(brush: PaintBrush): PaintBrush {
  const base = defaultPaintBrush();
  return {
    mode: brush.mode === 'weight' ? 'weight' : 'vertex',
    tool: PAINT_TOOLS.includes(brush.tool) ? brush.tool : base.tool,
    radius: clamp(brush.radius, 0.001, 100),
    strength: clamp(brush.strength, 0, 1),
    falloff: ['smooth', 'sharp', 'root', 'linear', 'constant', 'custom'].includes(brush.falloff)
      ? brush.falloff
      : base.falloff,
    falloffCurve: brush.falloffCurve?.slice(0, 32).map((v) => clamp(v, 0, 1)),
    spacing: clamp(brush.spacing, 0.01, 2),
    symmetry: [
      brush.symmetry?.[0] === true,
      brush.symmetry?.[1] === true,
      brush.symmetry?.[2] === true,
    ],
    radialCount: Math.max(1, Math.min(64, Math.round(brush.radialCount ?? 1))),
    radialAxis: brush.radialAxis === 0 || brush.radialAxis === 2 ? brush.radialAxis : 1,
    tileOffsets: [0, 1, 2].map((axis) =>
      clamp(Math.abs(brush.tileOffsets?.[axis] ?? 0), 0, 1000),
    ) as Vec3,
    color: clampColor(brush.color, base.color),
    color2: clampColor(brush.color2, base.color2),
    blend: PAINT_BLEND_MODES.includes(brush.blend) ? brush.blend : 'mix',
    weight: clamp(brush.weight, 0, 1),
    weight2: clamp(brush.weight2, 0, 1),
    group: (brush.group || base.group).slice(0, 100),
    autoNormalize: brush.autoNormalize === true,
    gradientAxis: brush.gradientAxis === 0 || brush.gradientAxis === 2 ? brush.gradientAxis : 1,
    texture: normalizeBrushTexture(brush.texture),
  };
}
