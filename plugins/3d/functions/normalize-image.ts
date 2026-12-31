import {
  ALPHA_MODES,
  COLOR_SPACES,
  EXTENSIONS,
  GENERATED,
  INTERPOLATIONS,
  MAX_IMAGE_SIZE,
  SOURCES,
} from './images';
import { base64ToBytes } from './images-base64-to-bytes';
import { clamp } from './images-clamp';
import { pick } from './images-pick';
import type {
  BlenderGeneratedImageType,
  BlenderImage,
  BlenderImageAlphaMode,
  BlenderImageColorSpace,
  BlenderImageExtension,
  BlenderImageInterpolation,
  BlenderImageSource,
} from './scene-types';

export function normalizeImage(value: unknown): BlenderImage {
  const m = (value ?? {}) as Partial<BlenderImage>;
  const width = Math.round(clamp(m.width, 1, MAX_IMAGE_SIZE, 256));
  const height = Math.round(clamp(m.height, 1, MAX_IMAGE_SIZE, 256));
  const color = Array.isArray(m.generatedColor) ? m.generatedColor : [];
  let pixelsBase64: string | undefined;
  if (typeof m.pixelsBase64 === 'string' && m.pixelsBase64) {
    const bytes = base64ToBytes(m.pixelsBase64);
    if (bytes && bytes.length === width * height * 4) pixelsBase64 = m.pixelsBase64;
  }
  const source = pick<BlenderImageSource>(SOURCES, m.source, pixelsBase64 ? 'packed' : 'generated');
  return {
    id: typeof m.id === 'string' && m.id ? m.id.slice(0, 100) : 'image',
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 200) : 'Image',
    width,
    height,
    source: pixelsBase64 ? source : source === 'external' ? 'external' : 'generated',
    generatedType: pick<BlenderGeneratedImageType>(GENERATED, m.generatedType, 'blank'),
    generatedColor: [
      clamp(color[0], 0, 1, 0.8),
      clamp(color[1], 0, 1, 0.8),
      clamp(color[2], 0, 1, 0.8),
      clamp(color[3], 0, 1, 1),
    ],
    colorSpace: pick<BlenderImageColorSpace>(COLOR_SPACES, m.colorSpace, 'sRGB'),
    alphaMode: pick<BlenderImageAlphaMode>(ALPHA_MODES, m.alphaMode, 'straight'),
    interpolation: pick<BlenderImageInterpolation>(INTERPOLATIONS, m.interpolation, 'linear'),
    extension: pick<BlenderImageExtension>(EXTENSIONS, m.extension, 'repeat'),
    fakeUser: m.fakeUser === true,
    ...(typeof m.filepath === 'string' && m.filepath ? { filepath: m.filepath.slice(0, 500) } : {}),
    ...(pixelsBase64 ? { pixelsBase64 } : {}),
  };
}
