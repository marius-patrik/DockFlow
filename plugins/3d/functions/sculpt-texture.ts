export type BrushTextureKind = 'none' | 'checker' | 'stripes' | 'rings' | 'noise' | 'image';

export type BrushTextureMapping = 'tiled' | 'stencil' | '3d';

export const BRUSH_TEXTURE_KINDS: BrushTextureKind[] = [
  'none',
  'checker',
  'stripes',
  'rings',
  'noise',
  'image',
];

export const BRUSH_TEXTURE_MAPPINGS: BrushTextureMapping[] = ['tiled', 'stencil', '3d'];

export interface BrushTexture {
  kind: BrushTextureKind;
  mapping: BrushTextureMapping;
  /** Repeats across the brush diameter (tiled/stencil) or pattern
   * frequency per object unit (3d). */
  scale: number;
  /** Pattern rotation in the tangent plane, degrees. */
  rotation: number;
  /** Pattern offset in texture space. */
  offset: [number, number];
  /** 0..1 blend between unmasked (0) and fully masked (1). */
  strength: number;
  invert: boolean;
  /** Grayscale image samples 0..1, row-major, for kind 'image'.
   * Bounded: at most 256×256. */
  image?: { width: number; height: number; data: number[] } | undefined;
}
export { brushTextureWeight } from './brush-texture-weight';
export { defaultBrushTexture } from './default-brush-texture';
export { normalizeBrushTexture } from './normalize-brush-texture';
