import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { StoredArtwork } from './artwork-store';
import { storeArtworkBytes } from './store-artwork-bytes';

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
