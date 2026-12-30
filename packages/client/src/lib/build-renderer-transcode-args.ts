import type { RendererProfile } from './video-cast';

/** ffmpeg argv for one renderer transcode stream (stdout pipe). */
export function buildRendererTranscodeArgs(inputPath: string, profile: RendererProfile): string[] {
  const args = ['-hide_banner', '-loglevel', 'error', '-i', inputPath];
  if (profile.id === 'audio') {
    args.push('-vn', '-c:a', 'aac', '-b:a', '192k', '-f', 'adts', 'pipe:1');
    return args;
  }
  const height = profile.maxHeight ?? 720;
  args.push(
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    `scale=-2:min(${height}\\,ih)`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-maxrate',
    `${profile.maxBitrateKbps ?? 6000}k`,
    '-bufsize',
    `${(profile.maxBitrateKbps ?? 6000) * 2}k`,
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ac',
    '2',
    '-f',
    'mpegts',
    'pipe:1',
  );
  return args;
}
