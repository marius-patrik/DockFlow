import { stat } from 'node:fs/promises';
import { runVideoCommand } from './run-video-command';
import { FFPROBE } from './video-constants';

export async function imageDimensions(
  file: string,
): Promise<{ width: number | null; height: number | null; bytes: number }> {
  const [info, probe] = await Promise.all([
    stat(file),
    runVideoCommand(
      [
        FFPROBE,
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_streams',
        '-select_streams',
        'v:0',
        file,
      ],
      15_000,
    ),
  ]);
  let width: number | null = null;
  let height: number | null = null;
  try {
    const parsed = JSON.parse(probe.stdout) as {
      streams?: Array<{ width?: number; height?: number }>;
    };
    width = parsed.streams?.[0]?.width ?? null;
    height = parsed.streams?.[0]?.height ?? null;
  } catch {
    // Dimensions are a readout; bytes still report.
  }
  return { width, height, bytes: info.size };
}
