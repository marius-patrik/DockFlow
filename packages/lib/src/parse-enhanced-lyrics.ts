import {
  type LyricLine,
  META_TAG,
  type ParsedLyrics,
  STAMP,
  WORD_STAMP,
} from '@dockflow/lib/music-lyrics-depth';
import { parseWords } from '@dockflow/lib/music-lyrics-depth-parse-words';
import { stampMs } from '@dockflow/lib/music-lyrics-depth-stamp-ms';

/** Parse LRC / enhanced A2 lyrics; plain text becomes plainLines. */
export function parseEnhancedLyrics(input: string | null | undefined): ParsedLyrics {
  const metadata: Record<string, string> = {};
  const lines: LyricLine[] = [];
  const plainLines: string[] = [];
  if (!input) {
    return { metadata, offsetMs: 0, lines, plainLines, synced: false, wordSynced: false };
  }
  const rawLines = input.split(/\r?\n/);
  for (const raw of rawLines) {
    const meta = META_TAG.exec(raw.trim());
    if (meta && !/^\d+$/.test(meta[1] ?? '')) {
      metadata[(meta[1] ?? '').toLowerCase()] = (meta[2] ?? '').trim();
    }
  }
  const offsetMs = Number.parseInt(metadata.offset ?? '0', 10) || 0;
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed || META_TAG.test(trimmed)) continue;
    const stamps = [...raw.matchAll(STAMP)];
    if (stamps.length === 0) {
      const plain = raw.replace(WORD_STAMP, '').trim();
      if (plain) plainLines.push(plain);
      continue;
    }
    const rest = raw.replace(STAMP, '');
    const { text, words } = parseWords(rest, offsetMs);
    for (const stamp of stamps) {
      lines.push({
        atMs: Math.max(0, stampMs(stamp[1] ?? '0', stamp[2] ?? '0', stamp[3]) + offsetMs),
        text,
        words,
      });
    }
  }
  lines.sort((a, b) => a.atMs - b.atMs);
  return {
    metadata,
    offsetMs,
    lines,
    plainLines,
    synced: lines.length > 0,
    wordSynced: lines.some((line) => line.words.length > 0),
  };
}
