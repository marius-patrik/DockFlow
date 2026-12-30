/** Extract frames / subtitles / audio single-purpose argv. */
export function buildExtractArgs(input: {
  inputPath: string;
  outputPath: string;
  kind: 'frames' | 'subtitle' | 'audio';
  streamIndex?: number | null;
  everySec?: number;
  format?: string;
}): string[] {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', input.inputPath];
  if (input.kind === 'frames') {
    args.push('-vf', `fps=1/${Math.max(1, input.everySec ?? 10)}`, '-q:v', '2', input.outputPath);
  } else if (input.kind === 'subtitle') {
    const codec = input.format === 'ass' ? 'ass' : input.format === 'vtt' ? 'webvtt' : 'srt';
    args.push('-map', `0:${input.streamIndex ?? 0}`, '-c:s', codec, input.outputPath);
  } else {
    args.push(
      '-map',
      input.streamIndex != null ? `0:${input.streamIndex}` : '0:a:0',
      '-c:a',
      'copy',
      input.outputPath,
    );
  }
  return args;
}
