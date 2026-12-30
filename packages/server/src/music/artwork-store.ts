import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import sharp from 'sharp';
import { ARTWORK_DIR } from './music-store-constants';

export interface StoredArtwork {
  object: string;
  path: string;
  format: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
}

const EXTENSION_BY_FORMAT: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  gif: 'gif',
  avif: 'avif',
};

export const MAX_ARTWORK_BYTES = 16 * 1024 * 1024;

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

export function artworkObjectPath(object: string): string | null {
  if (!/^[a-f0-9]{64}\.(jpg|png|webp|gif|avif)$/.test(object)) return null;
  return path.join(ARTWORK_DIR, object);
}

/** Extract one attached-picture stream from an audio file, byte-exact. */
export async function extractEmbeddedArtwork(
  file: string,
  streamIndex: number,
): Promise<StoredArtwork | null> {
  const proc = Bun.spawn(
    [
      process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      file,
      '-map',
      `0:${streamIndex}`,
      '-frames:v',
      '1',
      '-c:v',
      'copy',
      '-f',
      'image2pipe',
      'pipe:1',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const [bytes, code] = await Promise.all([new Response(proc.stdout).arrayBuffer(), proc.exited]);
  if (code !== 0 || !bytes.byteLength) return null;
  return storeArtworkBytes(new Uint8Array(bytes)).catch((error: unknown) => {
    ignoreCaughtError(
      'extract embedded artwork in artwork store',
      error,
      'unreadable response body is an expected probe outcome',
    );
    return null;
  });
}
