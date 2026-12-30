import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import sharp from 'sharp';

/**
 * Server-side wallpaper processing: validate the uploaded bytes are a
 * real raster image, cap the dimensions, strip metadata and re-encode
 * as WebP. The client only sends bytes and renders the result; the
 * stored object is always this normalised form, whatever was uploaded
 * (PNG/JPEG/WebP/GIF/AVIF in, one WebP out — animated inputs keep
 * their first frame, as a backdrop is a still surface).
 */
export const MAX_WALLPAPER_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_WALLPAPER_WIDTH = 3840;
export const MAX_WALLPAPER_HEIGHT = 2160;

const SUPPORTED_FORMATS = new Set(['png', 'jpeg', 'webp', 'gif', 'avif', 'tiff']);

export interface ProcessedWallpaper {
  bytes: Uint8Array;
  width: number;
  height: number;
  contentType: 'image/webp';
}

export async function processWallpaperImage(bytes: Uint8Array): Promise<ProcessedWallpaper> {
  if (!bytes.length || bytes.length > MAX_WALLPAPER_UPLOAD_BYTES) {
    throw new Error(
      `Wallpaper image must be between 1 byte and ${MAX_WALLPAPER_UPLOAD_BYTES / 1024 / 1024} MB`,
    );
  }
  const image = sharp(Buffer.from(bytes), { limitInputPixels: 64_000_000 });
  const metadata = await image.metadata().catch((error: unknown) => {
    ignoreCaughtError(
      'process wallpaper image',
      error,
      'unreadable media is an expected probe outcome',
    );
    return null;
  });
  if (!metadata?.format || !SUPPORTED_FORMATS.has(metadata.format) || !metadata.width) {
    throw new Error('Wallpaper is not a supported image (PNG, JPEG, WebP, GIF, AVIF or TIFF)');
  }
  const { data, info } = await image
    .rotate()
    .resize(MAX_WALLPAPER_WIDTH, MAX_WALLPAPER_HEIGHT, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return {
    bytes: new Uint8Array(data),
    width: info.width,
    height: info.height,
    contentType: 'image/webp',
  };
}
