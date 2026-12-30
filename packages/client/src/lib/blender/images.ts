import type { PartialUndefined } from '../omit-undefined';
import type {
  BlenderImage,
  BlenderImageColorSpace,
  BlenderImageExtension,
  BlenderImageInterpolation,
  BlenderPaintBlendMode,
  BlenderPaintSlot,
  Vec2,
  Vec3,
} from './scene-types';

export const MAX_IMAGE_SIZE = 512;

export const MAX_IMAGES = 64;

export const SOURCES = ['generated', 'packed', 'external'] as const;

export const GENERATED = ['blank', 'uvGrid', 'colorGrid'] as const;

export const COLOR_SPACES = ['sRGB', 'linear', 'nonColor', 'acescg'] as const;

export const ALPHA_MODES = ['straight', 'premultiplied', 'none'] as const;

export const INTERPOLATIONS = ['linear', 'closest', 'cubic', 'smart'] as const;

export const EXTENSIONS = ['repeat', 'clip', 'extend', 'mirror'] as const;

export const PAINT_CHANNELS = ['baseColor', 'roughness', 'metallic', 'normal', 'emission'] as const;

export const PAINT_BLEND_MODES = [
  'mix',
  'multiply',
  'add',
  'subtract',
  'overlay',
  'screen',
  'darken',
  'lighten',
] as const;

export const pixelCache = new WeakMap<BlenderImage, { key: string; bytes: Uint8Array }>();

export interface ImageSampleOptions {
  extension?: BlenderImageExtension;
  interpolation?: BlenderImageInterpolation;
  colorSpace?: BlenderImageColorSpace;
}

export interface TexturePaintStroke {
  /** Dab centres in UV space. */
  points: Vec2[];
  /** Brush radius in UV units. */
  radius: number;
  /** Brush colour, linear RGB. */
  color: Vec3;
  strength: number;
  blendMode: BlenderPaintBlendMode;
  /** 0 = hard edge, 1 = full smooth falloff. */
  falloff: number;
}

export type PaintSlotOperator =
  'add' | 'remove' | 'duplicate' | 'moveUp' | 'moveDown' | 'setActive' | 'update';

export interface PaintSlotOperatorOptions {
  index?: number | undefined;
  slot?: PartialUndefined<BlenderPaintSlot> | undefined;
  newId?: string | undefined;
}

export interface ImageStatistics {
  total: number;
  packed: number;
  generated: number;
  external: number;
  users: Record<string, number>;
  unused: string[];
}

export type ImageOperator =
  'duplicate' | 'delete' | 'purgeUnused' | 'toggleFakeUser' | 'pack' | 'reload';
