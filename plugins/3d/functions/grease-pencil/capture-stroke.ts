import type { BlenderGreasePencilPoint, BlenderGreasePencilStroke, Vec3 } from '../scene-types';
import { clamp } from './clamp';
import {
  GREASE_PENCIL_BRUSHES,
  type GreasePencilBrush,
  type GreasePencilBrushSettings,
} from './grease-pencil-catalogue';
import { noise } from './noise';
import { point } from './point';
import { pressureFactor } from './pressure-factor';
import { strokeFrom } from './stroke-from';

/** Capture a drawn stroke: stabilizer smoothing, seeded jitter,
 * pressure radius/opacity, placement offset, auto-merge. */
export function captureStroke(
  positions: Vec3[],
  pressures: number[],
  brushName: GreasePencilBrush,
  settings: Partial<GreasePencilBrushSettings>,
  materialId: string,
  options: { offset?: Vec3; autoMerge?: boolean; seed?: number } = {},
): BlenderGreasePencilStroke {
  const brush = { ...GREASE_PENCIL_BRUSHES[brushName], ...settings };
  const offset = options.offset ?? [0, 0, 0];
  const smoothed: Vec3[] = [];
  positions.forEach((position, index) => {
    const previous = smoothed[index - 1];
    if (!previous || brush.stabilizer <= 0) {
      smoothed.push([...position]);
    } else {
      const factor = clamp(brush.stabilizer, 0, 0.95);
      smoothed.push(
        position.map(
          (value, axis) => (previous[axis] as number) * factor + value * (1 - factor),
        ) as Vec3,
      );
    }
  });
  const stroke = strokeFrom(materialId, smoothed, { fill: brushName === 'fill' });
  stroke.cyclic = brushName === 'fill';
  stroke.points = smoothed.map((position, index) => {
    const pressure = pressureFactor(brush.pressureCurve, pressures[index] ?? 1);
    const entry = point(
      [
        position[0] + offset[0] + noise(options.seed ?? 1, index) * brush.jitter,
        position[1] + offset[1] + noise((options.seed ?? 1) + 7, index) * brush.jitter,
        position[2] + offset[2],
      ],
      Math.max(0.0001, brush.radius * (0.25 + 0.75 * pressure) * brush.aspect),
      clamp(brush.strength * (0.3 + 0.7 * pressure), 0, 1),
    );
    entry.rotation = brush.angle;
    entry.uv = [smoothed.length > 1 ? index / (smoothed.length - 1) : 0, 0];
    return entry;
  });
  if (options.autoMerge && stroke.points.length > 2) {
    const first = stroke.points[0] as BlenderGreasePencilPoint;
    const last = stroke.points[stroke.points.length - 1] as BlenderGreasePencilPoint;
    const distance = Math.hypot(
      first.position[0] - last.position[0],
      first.position[1] - last.position[1],
    );
    if (distance < brush.radius * 4) stroke.cyclic = true;
  }
  return stroke;
}
