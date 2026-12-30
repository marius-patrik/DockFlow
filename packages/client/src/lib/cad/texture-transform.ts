import type { CadAppearance } from '../cad-types';

/** Texture UV transform (repeat/rotation) for the viewport material. */
export function textureTransform(appearance: CadAppearance): {
  repeat: number;
  rotationRad: number;
  bumpScale: number;
} {
  return {
    repeat: appearance.texture?.scale ?? 1,
    rotationRad: ((appearance.texture?.rotation ?? 0) * Math.PI) / 180,
    bumpScale: appearance.texture?.bumpScale ?? 0,
  };
}
