import { metadataFromProbeTags } from '@dockflow/client/lib/metadata-from-probe-tags';
import { extendedMetadataFromProbeTags } from '@dockflow/plugin-music/functions/music-metadata-depth';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { metadataFromProbeTags } from '@dockflow/plugin-music/functions/music-metadata';
import { extendedMetadataFromProbeTags } from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import { runCommand } from './run-command';

export interface EmbeddedPicture {
  index: number;
  codec: string;
  width: number | null;
  height: number | null;
  description: string;
}

/**
 * ffprobe one audio file: core tags, extended tags (slice 29) and the
 * attached-picture inventory (front cover + booklet images). Tag names
 * from ID3/Vorbis/MP4/APE containers all land in the same mapping.
 */
export async function probeAudio(file: string) {
  const result = await runCommand(
    [
      process.env.DOCKFLOW_FFPROBE ?? 'ffprobe',
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      file,
    ],
    30_000,
  );
  if (result.code !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout) as {
      format?: { duration?: string; format_name?: string; tags?: Record<string, string> };
      streams?: Array<{
        index?: number;
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        disposition?: { attached_pic?: number };
        tags?: Record<string, string>;
      }>;
    };
    const streams = parsed.streams ?? [];
    const streamTags = streams.find((stream) => stream.codec_type === 'audio')?.tags ?? {};
    const tags = { ...streamTags, ...(parsed.format?.tags ?? {}) };
    const core = metadataFromProbeTags(tags);
    const hasAudio = streams.some((stream) => stream.codec_type === 'audio');
    const pictures: EmbeddedPicture[] = streams
      .filter(
        (stream) =>
          stream.disposition?.attached_pic === 1 || (hasAudio && stream.codec_type === 'video'),
      )
      .map((stream) => ({
        index: stream.index ?? 0,
        codec: stream.codec_name ?? '',
        width: stream.width ?? null,
        height: stream.height ?? null,
        description: stream.tags?.comment ?? stream.tags?.description ?? stream.tags?.title ?? '',
      }));
    return {
      ...core,
      extended: extendedMetadataFromProbeTags(tags, {
        artist: core.artist,
        genre: core.genre,
      }),
      pictures,
      durationMs: parsed.format?.duration
        ? Math.round(Number(parsed.format.duration) * 1000)
        : undefined,
      format: parsed.format?.format_name,
    };
  } catch (error) {
    ignoreCaughtError(
      'has audio in probe audio',
      error,
      'unreadable media is an expected probe outcome',
    );
    return null;
  }
}
