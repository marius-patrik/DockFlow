import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { sha256Hex } from '../sha256-hex';
import type { DerivativeProducer } from './media-derivative-handler';

/**
 * HLS derivative (database.md §9, row 28): recipe v1 is a VOD HLS
 * rendition — H.264 (veryfast, CRF 28) scaled inside 1280x720, never
 * enlarged, capped at 30 fps, first audio stream as AAC 96k when
 * present, 6-second MPEG-TS segments. The derivative blob is the
 * playlist (`application/vnd.apple.mpegurl`); segments ride as extra
 * blobs catalogued by the handler and named in
 * `metadata.segments` ({name, sha256, sizeBytes}) — that manifest is
 * the GC/export/quota reference for segment bytes. ffmpeg writes to
 * a temp directory (HLS is multi-file by construction; a pipe cannot
 * carry it), source bytes arrive on stdin, and the directory is
 * always removed. Output and time are capped inside the job lease;
 * an unknown recipe version throws instead of producing v1 bytes
 * under a v2 label.
 */
const MAX_HLS_BYTES = 512 * 1024 * 1024;
const MAX_HLS_SEGMENTS = 10_000;
const HLS_TIMEOUT_MS = 240_000;

function runFfmpegToDirectory(args: readonly string[], sourceBytes: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg', [...args], {
      stdio: ['pipe', 'ignore', 'pipe'],
    });
    let stderr = '';
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill('SIGKILL');
      reject(error);
    };
    const timer = setTimeout(
      () => fail(new Error(`hls derivative: ffmpeg timed out after ${HLS_TIMEOUT_MS}ms`)),
      HLS_TIMEOUT_MS,
    );
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-4000);
    });
    child.on('error', (error) => {
      fail(
        new Error(
          `hls derivative: ffmpeg is required for this derivative (${error.message}); ` +
            'install ffmpeg or set DOCKFLOW_FFMPEG',
        ),
      );
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`hls derivative: ffmpeg exited ${code}: ${stderr.slice(-500)}`));
    });
    child.stdin.on('error', () => {
      // ffmpeg exited before consuming the source; close reports why.
    });
    child.stdin.end(Buffer.from(sourceBytes));
  });
}

export const hlsProducer: DerivativeProducer = {
  derivativeKind: 'hls',
  produce: async ({ sourceBytes, recipeVersion }) => {
    if (recipeVersion !== 1) {
      throw new Error(`hls recipe v${recipeVersion} is not implemented (only v1)`);
    }
    const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-hls-'));
    try {
      await runFfmpegToDirectory(
        [
          '-v',
          'error',
          '-i',
          'pipe:0',
          '-map',
          '0:v:0',
          '-map',
          '0:a:0?',
          '-vf',
          "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30",
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '28',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-f',
          'hls',
          '-hls_time',
          '6',
          '-hls_playlist_type',
          'vod',
          '-hls_segment_filename',
          path.join(dir, 'segment-%05d.ts'),
          path.join(dir, 'index.m3u8'),
        ],
        sourceBytes,
      );
      const playlist = await readFile(path.join(dir, 'index.m3u8'));
      const playlistText = playlist.toString('utf8');
      if (!playlistText.startsWith('#EXTM3U')) {
        throw new Error('hls derivative: ffmpeg produced no valid playlist');
      }
      const segmentNames = (await readdir(dir))
        .filter((name) => /^segment-\d{5}\.ts$/.test(name))
        .sort();
      if (segmentNames.length === 0) {
        throw new Error('hls derivative: ffmpeg produced no segments');
      }
      if (segmentNames.length > MAX_HLS_SEGMENTS) {
        throw new Error(`hls derivative: ${segmentNames.length} segments over cap`);
      }
      const extraBlobs: { name: string; bytes: Uint8Array; contentType: string }[] = [];
      const segments: { name: string; sha256: string; sizeBytes: number }[] = [];
      let totalBytes = playlist.byteLength;
      for (const name of segmentNames) {
        if (!playlistText.includes(name)) {
          throw new Error(`hls derivative: playlist does not reference ${name}`);
        }
        const bytes = new Uint8Array(await readFile(path.join(dir, name)));
        totalBytes += bytes.byteLength;
        if (totalBytes > MAX_HLS_BYTES) {
          throw new Error(`hls derivative: output exceeds ${MAX_HLS_BYTES} bytes`);
        }
        extraBlobs.push({ name, bytes, contentType: 'video/mp2t' });
        segments.push({ name, sha256: sha256Hex(bytes), sizeBytes: bytes.byteLength });
      }
      return {
        bytes: new Uint8Array(playlist),
        contentType: 'application/vnd.apple.mpegurl',
        extraBlobs,
        metadata: {
          format: 'hls',
          segmentSeconds: 6,
          maxWidth: 1280,
          maxHeight: 720,
          maxFps: 30,
          videoCodec: 'h264',
          audioCodec: 'aac',
          segments,
        },
      };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
};
