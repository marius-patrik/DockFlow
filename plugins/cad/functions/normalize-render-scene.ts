import { defaultRenderScene } from './default-render-scene';
import type { CadRenderScene } from './render-types';

export function normalizeRenderScene(scene: CadRenderScene): CadRenderScene {
  const base = defaultRenderScene(scene.id || 'scene-1', scene.name || 'Render scene');
  const clamp = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  return {
    ...base,
    ...scene,
    environmentRotation: clamp(scene.environmentRotation, -360, 360, 0),
    exposure: clamp(scene.exposure, 0.05, 8, 1),
    ground: {
      ...base.ground,
      ...scene.ground,
      offsetMm: clamp(scene.ground?.offsetMm ?? 0, 0, 10000, 0),
    },
    camera: {
      azimuthDeg: clamp(scene.camera?.azimuthDeg ?? 35, -720, 720, 35),
      elevationDeg: clamp(scene.camera?.elevationDeg ?? 24, -89, 89, 24),
      distanceScale: clamp(scene.camera?.distanceScale ?? 3.2, 1.05, 30, 3.2),
      focalLengthMm: clamp(scene.camera?.focalLengthMm ?? 50, 8, 400, 50),
      focusScale: clamp(scene.camera?.focusScale ?? 1, 0.1, 10, 1),
      aperture: clamp(scene.camera?.aperture ?? 16, 0.7, 64, 16),
    },
    resolution: {
      preset: scene.resolution?.preset ?? 'custom',
      width: Math.round(clamp(scene.resolution?.width ?? 1280, 16, 4096, 1280)),
      height: Math.round(clamp(scene.resolution?.height ?? 720, 16, 4096, 720)),
    },
    samples: Math.round(clamp(scene.samples ?? 1, 1, 3, 1)),
  };
}
