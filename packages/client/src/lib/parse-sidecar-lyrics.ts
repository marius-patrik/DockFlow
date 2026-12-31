import type { ParsedLyrics } from './music-lyrics-depth';
import { parseEnhancedLyrics } from './parse-enhanced-lyrics';

/** Validate + parse a sidecar .lrc file. */
export function parseSidecarLyrics(
  fileName: string,
  content: string,
): { ok: boolean; reason: string; parsed: ParsedLyrics } {
  if (!/\.lrc$/i.test(fileName.trim())) {
    return { ok: false, reason: 'not-an-lrc-file', parsed: parseEnhancedLyrics('') };
  }
  const parsed = parseEnhancedLyrics(content);
  if (!parsed.synced && parsed.plainLines.length === 0) {
    return { ok: false, reason: 'empty-lyrics', parsed };
  }
  return { ok: true, reason: parsed.synced ? 'synced' : 'plain', parsed };
}
