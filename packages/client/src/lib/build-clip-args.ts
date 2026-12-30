import type { ClipRequest } from './video-more';
import { escapeDrawtext } from './video-more-escape-drawtext';

/** Typed ffmpeg argv for a clip export (no shell, caption escaped). */
export function buildClipArgs(input: string, output: string, request: ClipRequest): string[] {
  const duration = request.endSec - request.startSec;
  const filters = [`fps=${request.fps}`, `scale=${request.width}:-2:flags=lanczos`];
  if (request.caption)
    filters.push(
      `drawtext=text='${escapeDrawtext(request.caption)}':fontsize=${Math.max(14, Math.round(request.width / 18))}:fontcolor=white:borderw=2:bordercolor=black:x=(w-text_w)/2:y=h-text_h-12`,
    );
  const args = [
    '-hide_banner',
    '-y',
    '-ss',
    String(request.startSec),
    '-i',
    input,
    '-t',
    String(duration),
  ];
  if (request.format === 'gif') {
    args.push(
      '-filter_complex',
      `[0:v]${filters.join(',')},split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer`,
      '-loop',
      '0',
    );
  } else if (request.format === 'webp') {
    args.push(
      '-vf',
      filters.join(','),
      '-c:v',
      'libwebp',
      '-lossless',
      '0',
      '-q:v',
      '70',
      '-loop',
      '0',
      '-an',
    );
  } else {
    args.push(
      '-vf',
      filters.join(','),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
    );
  }
  args.push(output);
  return args;
}
