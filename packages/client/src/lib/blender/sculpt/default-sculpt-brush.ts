import { defaultBrushTexture } from '@/lib/blender/default-brush-texture';
import type { SculptBrush } from './sculpt-types';

export function defaultSculptBrush(): SculptBrush {
  return {
    type: 'draw',
    radius: 0.5,
    strength: 0.5,
    falloff: 'smooth',
    invert: false,
    spacing: 0.1,
    planeOffset: 0,
    autosmooth: 0,
    symmetry: [false, false, false],
    faceSetId: 1,
    color: [0.8, 0.2, 0.2],
    radialCount: 1,
    radialAxis: 1,
    tileOffsets: [0, 0, 0],
    poseMode: 'rotate',
    poseSegments: 1,
    clothMass: 1,
    clothDamping: 0.5,
    clothGravity: 1,
    strokeMethod: 'space',
    jitter: 0,
    lazyRadius: 0,
    hardness: 0,
    detailSize: 0.05,
    symmetryLock: [false, false, false],
    pressureStrength: true,
    pressureRadius: false,
    seed: 1,
    texture: defaultBrushTexture(),
    normalRadius: 0,
    stabilizer: 0,
    pressureCurve: [0, 0.25, 0.5, 0.75, 1],
  };
}
