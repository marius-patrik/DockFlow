import { defaultPictureFormat } from './default-picture-format';
import type { PictureFormat } from './picture-format';

/** Word Reset Picture: natural size, no crop/corrections/border. */
export function resetPictureFormat(
  format: PictureFormat,
  naturalWidth: number,
  naturalHeight: number,
): PictureFormat {
  return defaultPictureFormat(naturalWidth, naturalHeight, format.altText);
}
