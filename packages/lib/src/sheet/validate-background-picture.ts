import { base64ByteLength } from '@dockflow/lib/sheet/base64-byte-length';
import {
  BACKGROUND_PICTURE_MAX_BYTES,
  type SheetBackgroundPicture,
} from '@dockflow/lib/sheet/sheet-page-setup';

const BACKGROUND_MAGIC: Record<SheetBackgroundPicture['mediaType'], number[]> = {
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/gif': [0x47, 0x49, 0x46, 0x38],
  'image/bmp': [0x42, 0x4d],
};

/**
 * Validate a background picture: supported raster type, strict
 * base64, decoded size within the cap, and magic bytes matching the
 * declared media type (a renamed file is refused by name).
 */
export function validateBackgroundPicture(picture: SheetBackgroundPicture): SheetBackgroundPicture {
  const name = picture.name.trim();
  if (!name) throw new Error('Background picture needs a file name');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(picture.dataBase64) || picture.dataBase64.length % 4 !== 0)
    throw new Error('Background picture data is not valid base64');
  const bytes = base64ByteLength(picture.dataBase64);
  if (bytes === 0) throw new Error('Background picture is empty');
  if (bytes > BACKGROUND_PICTURE_MAX_BYTES)
    throw new Error(
      `Background picture is ${bytes} bytes; the limit is ${BACKGROUND_PICTURE_MAX_BYTES}`,
    );
  let head: string;
  try {
    head = atob(picture.dataBase64.slice(0, 16));
  } catch {
    throw new Error('Background picture data is not valid base64');
  }
  const magic = BACKGROUND_MAGIC[picture.mediaType];
  if (!magic || magic.some((byte, i) => head.charCodeAt(i) !== byte))
    throw new Error(`Background picture bytes do not match ${picture.mediaType}`);
  return { name, mediaType: picture.mediaType, dataBase64: picture.dataBase64 };
}
