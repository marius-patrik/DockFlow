import type { DerivativeProducer } from './media-derivative-handler';
import { runFfmpegPipe } from './run-ffmpeg-pipe';

/**
 * Video proxy derivative (database.md §9): recipe v1 is a
 * streamable fragmented-MP4 rendition — H.264 (veryfast, CRF 28)
 * scaled inside 1280x720, never enlarged, capped at 30 fps, with
 * the first audio stream as AAC 96k when present. Fragmented MP4
 * is what lets ffmpeg write a playable proxy to a pipe without a
 * seekable output file. The producer owns recipe semantics — an
 * unknown version throws (dead-letters visibly) instead of
 * producing v1 bytes under a v2 label. Output and time are capped
 * inside the job lease; exceeding either fails with the reason
 * kept on the job.
 */
const MAX_PROXY_BYTES = 256 * 1024 * 1024;

export const videoProxyProducer: DerivativeProducer = {
  derivativeKind: 'proxy',
  produce: async ({ sourceBytes, recipeVersion }) => {
    if (recipeVersion !== 1) {
      throw new Error(`proxy recipe v${recipeVersion} is not implemented (only v1)`);
    }
    const bytes = await runFfmpegPipe({
      label: 'proxy derivative',
      args: [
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
        '-movflags',
        '+frag_keyframe+empty_moov+default_base_moof',
        '-f',
        'mp4',
        'pipe:1',
      ],
      sourceBytes,
      maxOutputBytes: MAX_PROXY_BYTES,
      timeoutMs: 240_000,
    });
    if (bytes.byteLength === 0) {
      throw new Error('proxy derivative: ffmpeg produced no bytes');
    }
    return {
      bytes,
      contentType: 'video/mp4',
      metadata: {
        format: 'mp4',
        maxWidth: 1280,
        maxHeight: 720,
        maxFps: 30,
        videoCodec: 'h264',
        audioCodec: 'aac',
      },
    };
  },
};
