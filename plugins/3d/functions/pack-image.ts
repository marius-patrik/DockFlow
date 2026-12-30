import { imagePixels } from './image-pixels';
import { bytesToBase64 } from './images-bytes-to-base64';
import type { BlenderImage } from './scene-types';

/** Materialise generated pixels as packed (painting/upload path). */
export function packImage(image: BlenderImage): BlenderImage {
  image.pixelsBase64 = bytesToBase64(imagePixels(image));
  if (image.source === 'generated') image.source = 'packed';
  return image;
}
