import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import sharp from 'sharp';
import { EXTENSION_BY_FORMAT, MAX_ARTWORK_BYTES, type StoredArtwork } from './artwork-store';
import { ARTWORK_DIR } from './music-store-constants';

/** Validate image bytes with sharp and store them content-addressed. */
export async function storeArtworkBytes(bytes: Uint8Array): Promise<StoredArtwork> {
  if (!bytes.length || bytes.length > MAX_ARTWORK_BYTES) {
    throw new Error(`Artwork must be between 1 byte and ${MAX_ARTWORK_BYTES / 1024 / 1024} MB`);
  }
  const metadata = await sharp(Buffer.from(bytes), { limitInputPixels: 64_000_000 })
    .metadata()
    .catch((error: unknown) => {
      ignoreCaughtError(
        'store artwork bytes in artwork store',
        error,
        'unreadable media is an expected probe outcome',
      );
      return null;
    });
  const extension = metadata?.format ? EXTENSION_BY_FORMAT[metadata.format] : undefined;
  if (!metadata || !extension || !metadata.width || !metadata.height) {
    throw new Error('Artwork is not a supported image (JPEG, PNG, WebP, GIF or AVIF)');
  }
  const hash = createHash('sha256').update(bytes).digest('hex');
  const object = `${hash}.${extension}`;
  const file = path.join(ARTWORK_DIR, object);
  await mkdir(ARTWORK_DIR, { recursive: true });
  if (!(await Bun.file(file).exists())) await Bun.write(file, bytes);
  return {
    object,
    path: file,
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    sizeBytes: bytes.length,
  };
}
