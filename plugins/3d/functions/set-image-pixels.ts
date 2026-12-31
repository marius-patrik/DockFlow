import { bytesToBase64 } from './images-bytes-to-base64';
import type { BlenderImage } from './scene-types';

export function setImagePixels(image: BlenderImage, bytes: Uint8Array): void {
  if (bytes.length !== image.width * image.height * 4) {
    throw new Error(
      `Pixel buffer ${bytes.length} does not match ${image.width}x${image.height} RGBA`,
    );
  }
  image.pixelsBase64 = bytesToBase64(bytes);
  image.source = 'packed';
}
