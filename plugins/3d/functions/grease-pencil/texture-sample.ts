import type { BlenderGreasePencilStroke, BlenderGreasePencilStrokeTexture } from '../scene-types';
import { clamp } from './clamp';
import { clone } from './clone';
import { finite } from './finite';

/** Texture-brush sampling (§14): deterministic procedural patterns
 * over a point's placed UV. Pure; the same texture + UV always
 * evaluates to the same factor, so documents persist the placement
 * and evaluation applies it. */

export const GREASE_PENCIL_TEXTURE_PATTERNS = ['checker', 'dots', 'stripes', 'noise'] as const;
export const GREASE_PENCIL_TEXTURE_PLACEMENTS = ['stroke', 'world'] as const;

export function normalizeGreasePencilTexture(
  raw: Partial<BlenderGreasePencilStrokeTexture> | undefined,
  fallback?: BlenderGreasePencilStrokeTexture,
): BlenderGreasePencilStrokeTexture {
  const base: BlenderGreasePencilStrokeTexture = fallback ?? {
    pattern: 'checker',
    placement: 'stroke',
    scale: 4,
    rotation: 0,
    offset: [0, 0],
    opacity: 1,
    strength: 0.85,
  };
  return {
    pattern: GREASE_PENCIL_TEXTURE_PATTERNS.includes(
      raw?.pattern as (typeof GREASE_PENCIL_TEXTURE_PATTERNS)[number],
    )
      ? (raw?.pattern as BlenderGreasePencilStrokeTexture['pattern'])
      : base.pattern,
    placement: GREASE_PENCIL_TEXTURE_PLACEMENTS.includes(
      raw?.placement as (typeof GREASE_PENCIL_TEXTURE_PLACEMENTS)[number],
    )
      ? (raw?.placement as BlenderGreasePencilStrokeTexture['placement'])
      : base.placement,
    scale: clamp(finite(raw?.scale, base.scale), 0.01, 1000),
    rotation: finite(raw?.rotation, base.rotation),
    offset: [finite(raw?.offset?.[0], base.offset[0]), finite(raw?.offset?.[1], base.offset[1])],
    opacity: clamp(finite(raw?.opacity, base.opacity), 0, 1),
    strength: clamp(finite(raw?.strength, base.strength), 0, 1),
  };
}

const hashCell = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const smooth = (value: number) => value * value * (3 - 2 * value);

/** Raw pattern value in [0, 1] at placed UV coordinates. */
export function sampleGreasePencilTexture(
  texture: BlenderGreasePencilStrokeTexture,
  uv: [number, number],
): number {
  const cos = Math.cos(texture.rotation);
  const sin = Math.sin(texture.rotation);
  const x = (uv[0] * cos - uv[1] * sin) * texture.scale + texture.offset[0];
  const y = (uv[0] * sin + uv[1] * cos) * texture.scale + texture.offset[1];
  switch (texture.pattern) {
    case 'checker':
      return (Math.floor(x) + Math.floor(y)) % 2 === 0 ? 1 : 0.15;
    case 'dots': {
      const dx = x - Math.floor(x) - 0.5;
      const dy = y - Math.floor(y) - 0.5;
      return clamp(1 - Math.hypot(dx, dy) * 2, 0, 1);
    }
    case 'stripes':
      return 0.5 + 0.5 * Math.sin(x * Math.PI * 2);
    case 'noise': {
      const cellX = Math.floor(x);
      const cellY = Math.floor(y);
      const fx = smooth(x - cellX);
      const fy = smooth(y - cellY);
      const top =
        hashCell(cellX, cellY) + (hashCell(cellX + 1, cellY) - hashCell(cellX, cellY)) * fx;
      const bottom =
        hashCell(cellX, cellY + 1) +
        (hashCell(cellX + 1, cellY + 1) - hashCell(cellX, cellY + 1)) * fx;
      return clamp(top + (bottom - top) * fy, 0, 1);
    }
  }
}

/** Opacity multiplier a texture applies at a point: strength blends
 * between untextured (1) and the pattern, opacity caps the result. */
export function greasePencilTextureFactor(
  texture: BlenderGreasePencilStrokeTexture | undefined,
  uv: [number, number],
): number {
  if (!texture) return 1;
  const sample = sampleGreasePencilTexture(texture, uv);
  return clamp((1 - texture.strength + texture.strength * sample) * texture.opacity, 0, 1);
}

/** Clone strokes with texture applied to point opacity/colour alpha.
 * Untextured strokes pass through cloned but otherwise unchanged. */
export function applyGreasePencilTexture(
  strokes: BlenderGreasePencilStroke[],
): BlenderGreasePencilStroke[] {
  const copy = clone(strokes);
  for (const stroke of copy) {
    if (!stroke.texture) continue;
    stroke.texture = normalizeGreasePencilTexture(stroke.texture);
    for (const entry of stroke.points) {
      const factor = greasePencilTextureFactor(stroke.texture, entry.uv);
      entry.opacity = clamp(entry.opacity * factor, 0, 1);
      entry.color = [
        entry.color[0],
        entry.color[1],
        entry.color[2],
        clamp(entry.color[3] * factor, 0, 1),
      ];
    }
  }
  return copy;
}
