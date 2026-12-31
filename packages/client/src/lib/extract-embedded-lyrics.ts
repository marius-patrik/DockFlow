import { EMBEDDED_FIELDS, type ParsedLyrics } from './music-lyrics-depth';
import { tagText } from './music-lyrics-depth-tag-text';
import { parseEnhancedLyrics } from './parse-enhanced-lyrics';

/** Extract lyrics from embedded tag shapes (USLT/SYLT/©lyr/…). */
export function extractEmbeddedLyrics(tags: Record<string, unknown> | null | undefined): {
  found: boolean;
  field: string | null;
  parsed: ParsedLyrics;
} {
  if (tags) {
    for (const field of EMBEDDED_FIELDS) {
      const raw = tagText(tags[field]).trim();
      // Language-prefixed USLT payloads arrive as "eng\0text" or "eng:text".
      const cleaned = raw.replace(/^[a-z]{3}[\0:]/, '').trim();
      if (cleaned) {
        return { found: true, field, parsed: parseEnhancedLyrics(cleaned) };
      }
    }
  }
  return { found: false, field: null, parsed: parseEnhancedLyrics('') };
}
