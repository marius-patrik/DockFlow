import { normalizePictureFormat } from './normalize-picture-format';
import { type PictureFormat, TEXT_WIDTH_CM } from './picture-format';

/** Natural size at 96 dpi, capped at the text width (Word insert size). */
export function defaultPictureFormat(
  naturalWidth: number,
  naturalHeight: number,
  altText = '',
): PictureFormat {
  const format = normalizePictureFormat({ altText });
  if (naturalWidth > 0 && naturalHeight > 0) {
    const widthCm = Math.min(TEXT_WIDTH_CM, (naturalWidth / 96) * 2.54);
    format.widthCm = Math.round(widthCm * 100) / 100;
    format.heightCm = Math.round(widthCm * (naturalHeight / naturalWidth) * 100) / 100;
  }
  return format;
}
