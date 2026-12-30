import { normalizeImage } from './normalize-image';
import type { BlenderImage } from './scene-types';

export function defaultImage(
  id: string,
  name: string,
  patch: Partial<BlenderImage> = {},
): BlenderImage {
  return normalizeImage({
    id,
    name,
    width: 256,
    height: 256,
    source: 'generated',
    generatedType: 'blank',
    generatedColor: [0.8, 0.8, 0.8, 1],
    colorSpace: 'sRGB',
    alphaMode: 'straight',
    interpolation: 'linear',
    extension: 'repeat',
    fakeUser: false,
    ...patch,
  });
}
