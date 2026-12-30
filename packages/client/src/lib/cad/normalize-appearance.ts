import type { CadAppearance } from '../cad-types';

const clamp01 = (value: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;

/** Validate/clamp an edited appearance (editor + agent input). */
export function normalizeAppearance(input: CadAppearance): CadAppearance {
  return {
    ...input,
    color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color.toLowerCase() : '#888888',
    roughness: clamp01(input.roughness, 0.5),
    metalness: clamp01(input.metalness, 0),
    reflectivity: clamp01(input.reflectivity, 0.4),
    opacity: input.opacity === undefined ? undefined : clamp01(input.opacity, 1),
    texture: input.texture
      ? {
          ...input.texture,
          scale: Math.min(100, Math.max(0.01, input.texture.scale || 1)),
          rotation: ((input.texture.rotation % 360) + 360) % 360,
          bumpScale:
            input.texture.bumpScale === undefined
              ? undefined
              : Math.min(2, Math.max(0, input.texture.bumpScale)),
        }
      : undefined,
  };
}
