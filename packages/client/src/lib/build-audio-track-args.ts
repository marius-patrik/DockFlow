/** One audio-CD track out of a CUE+audio image, FLAC (lossless). */
export function buildAudioTrackArgs(
  ffmpeg: string,
  absAudio: string,
  startSec: number,
  endSec: number | null,
  outputPath: string,
): string[] {
  const args = [
    ffmpeg,
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-ss',
    startSec.toFixed(3),
    ...(endSec !== null && endSec > startSec ? ['-to', endSec.toFixed(3)] : []),
    '-i',
    absAudio,
    '-vn',
    '-c:a',
    'flac',
    outputPath,
  ];
  return args;
}
