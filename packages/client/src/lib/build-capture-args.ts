import type { CaptureRequest } from './video-disc';

/** Server capture: ffmpeg device input → live HLS (preview + record;
 * stop remuxes segments to one file). Desktop streaming to sout is the
 * same session fed through the slice-4 stream-out path. */
export function buildCaptureArgs(ffmpeg: string, req: CaptureRequest): string[] {
  const p = req.profile;
  const args = [ffmpeg, '-hide_banner', '-loglevel', 'error', '-y'];
  const videoSize = p.width ? ['-video_size', `${p.width}x${p.height}`] : [];
  const frameRate = p.fps ? ['-framerate', String(p.fps)] : [];

  if (req.platform === 'linux') {
    if (req.kind === 'camera')
      args.push('-f', 'v4l2', ...videoSize, ...frameRate, '-i', req.device);
    else if (req.kind === 'screen')
      args.push('-f', 'x11grab', ...videoSize, ...frameRate, '-i', req.device || ':0.0');
    else args.push('-f', 'alsa', '-i', req.device || 'default');
    if (req.kind !== 'microphone' && req.audioDevice)
      args.push('-f', 'alsa', '-i', req.audioDevice);
  } else if (req.platform === 'darwin') {
    const input =
      req.kind === 'microphone'
        ? `none:${req.device || '0'}`
        : `${req.device || '0'}:${req.audioDevice ?? 'none'}`;
    args.push('-f', 'avfoundation', ...frameRate, '-i', input);
  } else {
    if (req.kind === 'screen') args.push('-f', 'gdigrab', ...frameRate, '-i', 'desktop');
    else
      args.push('-f', 'dshow', '-i', `${req.kind === 'camera' ? 'video' : 'audio'}=${req.device}`);
    if (req.kind === 'camera' && req.audioDevice)
      args.push('-f', 'dshow', '-i', `audio=${req.audioDevice}`);
  }

  if (req.durationSec) args.push('-t', String(req.durationSec));
  if (req.kind === 'microphone' || p.id === 'audio') {
    args.push('-vn', '-c:a', 'aac', '-b:a', String(p.audioBitrate), '-ac', '2');
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      String(p.videoBitrate),
      '-g',
      String(Math.max(30, p.fps * 2)),
      '-c:a',
      'aac',
      '-b:a',
      String(p.audioBitrate),
      '-ac',
      '2',
    );
  }
  const segPattern = req.playlistPath.replace(/index\.m3u8$/, 'seg%05d.ts');
  args.push(
    '-f',
    'hls',
    '-hls_time',
    '2',
    '-hls_list_size',
    '0',
    '-hls_segment_filename',
    segPattern,
    req.playlistPath,
  );
  return args;
}
