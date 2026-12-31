import type { LyricLine } from '@dockflow/lib/music-lyrics-depth';
import { serializeLyricsLrc } from '@dockflow/lib/serialize-lyrics-lrc';
import { sidecarLyricsName } from '@dockflow/lib/sidecar-lyrics-name';

/**
 * Lyrics editing save plan: sidecar .lrc or embedded tag, with
 * validation. The write itself goes through existing file/tag
 * paths; this is the checked contract for it.
 */
export function planLyricsSave(input: {
  target: 'sidecar' | 'embedded';
  lines?: LyricLine[] | undefined;
  plain?: string | undefined;
  trackFileName?: string | undefined;
  metadata?: Record<string, string> | undefined;
}): {
  ok: boolean;
  problems: string[];
  fileName: string | null;
  tagField: string | null;
  content: string;
  undo: string;
} {
  const problems: string[] = [];
  const lines = input.lines ?? [];
  const plain = (input.plain ?? '').trim();
  if (lines.length === 0 && !plain) problems.push('no-lyrics-content');
  for (let i = 1; i < lines.length; i += 1) {
    if ((lines[i]?.atMs ?? 0) < (lines[i - 1]?.atMs ?? 0)) {
      problems.push('timestamps-not-monotonic');
      break;
    }
  }
  if (input.target === 'sidecar' && !input.trackFileName) {
    problems.push('track-file-name-required');
  }
  const content = lines.length > 0 ? serializeLyricsLrc(lines, input.metadata) : plain;
  return {
    ok: problems.length === 0,
    problems,
    fileName:
      input.target === 'sidecar' && input.trackFileName
        ? sidecarLyricsName(input.trackFileName)
        : null,
    tagField: input.target === 'embedded' ? (lines.length > 0 ? 'SYLT' : 'USLT') : null,
    content,
    undo:
      input.target === 'sidecar'
        ? 'Delete or restore the previous .lrc sidecar to undo.'
        : 'Restore the previous embedded lyrics tag to undo.',
  };
}
