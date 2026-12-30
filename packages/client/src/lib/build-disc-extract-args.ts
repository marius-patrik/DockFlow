// ------------------------------------------------------------- extract ----

/** ffmpeg argv to extract a disc title into one playable file (stream
 * copy — chapters/audio/subtitle streams preserved where the container
 * allows). VOB parts join via the concat protocol. */
export function buildDiscExtractArgs(
  ffmpeg: string,
  absFiles: string[],
  outputPath: string,
): string[] {
  if (absFiles.length === 0) throw new Error('title has no files');
  const input = absFiles.length === 1 ? absFiles[0]! : `concat:${absFiles.join('|')}`;
  return [
    ffmpeg,
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-fflags',
    '+genpts',
    '-i',
    input,
    '-map',
    '0',
    '-c',
    'copy',
    '-avoid_negative_ts',
    'make_zero',
    '-map_chapters',
    '0',
    outputPath,
  ];
}
