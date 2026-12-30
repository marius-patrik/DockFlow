import { spawn } from 'node:child_process';

export async function encodeVideo(
  frames: Array<{ width: number; height: number; rgba: Uint8Array }>,
  fps: number,
  format: 'mp4' | 'webm',
): Promise<Buffer> {
  const ffmpeg = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
  const firstFrame = frames[0];
  if (!firstFrame) throw new Error('no frames to encode');
  const { width, height } = firstFrame;
  const evenWidth = width - (width % 2);
  const evenHeight = height - (height % 2);
  const args = [
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${width}x${height}`,
    '-r',
    String(fps),
    '-i',
    'pipe:0',
    '-vf',
    `crop=${evenWidth}:${evenHeight}`,
    ...(format === 'mp4'
      ? [
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-crf',
          '20',
          '-movflags',
          'frag_keyframe+empty_moov+default_base_moof',
        ]
      : [
          '-c:v',
          'libvpx-vp9',
          '-pix_fmt',
          'yuv420p',
          '-b:v',
          '0',
          '-crf',
          '32',
          '-deadline',
          'good',
          '-cpu-used',
          '4',
        ]),
    '-f',
    format,
    'pipe:1',
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2000);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-400)}`));
    });
    child.stdin.on('error', () => {});
    for (const frame of frames) child.stdin.write(Buffer.from(frame.rgba));
    child.stdin.end();
  });
}
