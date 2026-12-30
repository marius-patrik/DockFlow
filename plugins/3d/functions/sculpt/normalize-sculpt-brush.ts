import { normalizeBrushTexture } from '@/lib/blender/normalize-brush-texture';
import type { Vec3 } from '@/lib/blender/scene-types/object-types';
import type { SculptStrokeMethod } from '@/lib/blender/sculpt-stroke';
import { defaultSculptBrush } from './default-sculpt-brush';
import { clamp, SCULPT_BRUSHES, type SculptBrush } from './sculpt-types';

export function normalizeSculptBrush(brush: SculptBrush): SculptBrush {
  const base = defaultSculptBrush();
  return {
    type: SCULPT_BRUSHES.includes(brush.type) ? brush.type : base.type,
    radius: clamp(brush.radius, 0.001, 100),
    strength: clamp(brush.strength, 0, 2),
    falloff: ['smooth', 'sharp', 'root', 'linear', 'constant', 'custom'].includes(brush.falloff)
      ? brush.falloff
      : base.falloff,
    falloffCurve: brush.falloffCurve?.slice(0, 32).map((v) => clamp(v, 0, 1)),
    invert: brush.invert === true,
    spacing: clamp(brush.spacing, 0.01, 2),
    planeOffset: clamp(brush.planeOffset, -10, 10),
    autosmooth: clamp(brush.autosmooth, 0, 1),
    symmetry: [
      brush.symmetry?.[0] === true,
      brush.symmetry?.[1] === true,
      brush.symmetry?.[2] === true,
    ],
    faceSetId: Math.max(0, Math.min(100000, Math.round(brush.faceSetId || 0))),
    color: [
      clamp(brush.color?.[0] ?? 0, 0, 1),
      clamp(brush.color?.[1] ?? 0, 0, 1),
      clamp(brush.color?.[2] ?? 0, 0, 1),
    ],
    radialCount: Math.max(1, Math.min(64, Math.round(brush.radialCount ?? 1))),
    radialAxis: brush.radialAxis === 0 || brush.radialAxis === 2 ? brush.radialAxis : 1,
    tileOffsets: [0, 1, 2].map((axis) =>
      clamp(Math.abs(brush.tileOffsets?.[axis] ?? 0), 0, 1000),
    ) as Vec3,
    poseMode: brush.poseMode === 'scale' || brush.poseMode === 'squash' ? brush.poseMode : 'rotate',
    poseSegments: Math.max(1, Math.min(16, Math.round(brush.poseSegments ?? 1))),
    clothMass: clamp(brush.clothMass ?? 1, 0.01, 100),
    clothDamping: clamp(brush.clothDamping ?? 0.5, 0, 1),
    clothGravity: clamp(brush.clothGravity ?? 1, -10, 10),
    strokeMethod: ['space', 'airbrush', 'anchored', 'line', 'curve'].includes(
      brush.strokeMethod ?? 'space',
    )
      ? (brush.strokeMethod as SculptStrokeMethod)
      : 'space',
    jitter: clamp(brush.jitter ?? 0, 0, 1),
    lazyRadius: clamp(brush.lazyRadius ?? 0, 0, 100),
    hardness: clamp(brush.hardness ?? 0, 0, 1),
    detailSize: clamp(brush.detailSize ?? 0.05, 0.0001, 10),
    symmetryLock: [
      brush.symmetryLock?.[0] === true,
      brush.symmetryLock?.[1] === true,
      brush.symmetryLock?.[2] === true,
    ],
    pressureStrength: brush.pressureStrength !== false,
    pressureRadius: brush.pressureRadius === true,
    seed: Math.round(brush.seed ?? 1),
    texture: normalizeBrushTexture(brush.texture),
    normalRadius: clamp(brush.normalRadius ?? 0, 0, 100),
    stabilizer: clamp(brush.stabilizer ?? 0, 0, 1),
    pressureCurve: brush.pressureCurve?.slice(0, 32).map((v) => clamp(v, 0, 1)),
  };
}
