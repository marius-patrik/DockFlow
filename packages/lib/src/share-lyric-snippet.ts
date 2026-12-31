import type { LyricLine } from '@dockflow/lib/music-lyrics-depth';

/** Selected lines as a shareable text card with credit. */
export function shareLyricSnippet(
  lines: LyricLine[],
  range: { fromIndex: number; toIndex: number },
  credit: { title?: string | undefined; artist?: string | undefined },
): { ok: boolean; reason: string; card: string; lineCount: number } {
  const from = Math.max(0, Math.min(range.fromIndex, range.toIndex));
  const to = Math.min(lines.length - 1, Math.max(range.fromIndex, range.toIndex));
  const selected = lines.slice(from, to + 1).filter((line) => line.text.trim());
  if (selected.length === 0) {
    return { ok: false, reason: 'empty-selection', card: '', lineCount: 0 };
  }
  const capped = selected.slice(0, 8);
  const creditLine = [credit.artist, credit.title].filter(Boolean).join(' — ');
  const card = [...capped.map((line) => line.text), creditLine ? `— ${creditLine}` : '']
    .filter(Boolean)
    .join('\n');
  return {
    ok: true,
    reason: selected.length > capped.length ? 'capped-at-8-lines' : 'ok',
    card,
    lineCount: capped.length,
  };
}
