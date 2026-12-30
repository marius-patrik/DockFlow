import { defaultBrushTexture } from './default-brush-texture';
import { BRUSH_TEXTURE_KINDS, BRUSH_TEXTURE_MAPPINGS, type BrushTexture } from './sculpt-texture';
import { clamp } from './sculpt-texture-clamp';

export function normalizeBrushTexture(texture: BrushTexture | undefined): BrushTexture {
  const base = defaultBrushTexture();
  if (!texture) return base;
  const width = Math.max(1, Math.min(256, Math.round(texture.image?.width ?? 1)));
  const height = Math.max(1, Math.min(256, Math.round(texture.image?.height ?? 1)));
  return {
    kind: BRUSH_TEXTURE_KINDS.includes(texture.kind) ? texture.kind : 'none',
    mapping: BRUSH_TEXTURE_MAPPINGS.includes(texture.mapping) ? texture.mapping : 'tiled',
    scale: clamp(texture.scale, 0.01, 256),
    rotation: clamp(texture.rotation, -360, 360),
    offset: [clamp(texture.offset?.[0] ?? 0, -16, 16), clamp(texture.offset?.[1] ?? 0, -16, 16)],
    strength: clamp(texture.strength, 0, 1),
    invert: texture.invert === true,
    image:
      texture.kind === 'image' && texture.image
        ? {
            width,
            height,
            data: Array.from({ length: width * height }, (_, i) =>
              clamp(texture.image?.data[i] ?? 0, 0, 1),
            ),
          }
        : undefined,
  };
}
