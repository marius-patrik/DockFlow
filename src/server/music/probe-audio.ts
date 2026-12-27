import { metadataFromProbeTags } from '../../lib/music-metadata';
import { runCommand } from './run-command';

export async function probeAudio(file: string) {
  const result = await runCommand(
    ['ffprobe', '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', file],
    30_000,
  );
  if (result.code !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout) as {
      format?: { duration?: string; format_name?: string; tags?: Record<string, string> };
      streams?: Array<{ codec_type?: string; tags?: Record<string, string> }>;
    };
    const streamTags = parsed.streams?.find((stream) => stream.codec_type === 'audio')?.tags ?? {};
    return {
      ...metadataFromProbeTags({ ...streamTags, ...(parsed.format?.tags ?? {}) }),
      durationMs: parsed.format?.duration
        ? Math.round(Number(parsed.format.duration) * 1000)
        : undefined,
      format: parsed.format?.format_name,
    };
  } catch {
    return null;
  }
}
