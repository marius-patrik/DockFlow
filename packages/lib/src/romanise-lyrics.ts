import { lyricsScript } from '@dockflow/lib/lyrics-script';
import { CYRILLIC, GREEK, type LyricsScript } from '@dockflow/lib/music-lyrics-depth';

/**
 * Romanise Cyrillic/Greek and fold Latin diacritics. CJK and other
 * scripts pass through unchanged with `changed: false` stated —
 * no invented readings.
 */
export function romaniseLyrics(text: string): {
  text: string;
  script: LyricsScript;
  changed: boolean;
} {
  const script = lyricsScript(text);
  let out = '';
  for (const char of text) {
    const lower = char.toLowerCase();
    const mapped = CYRILLIC[lower] ?? GREEK[lower];
    if (mapped != null) {
      out += char === lower ? mapped : mapped.charAt(0).toUpperCase() + mapped.slice(1);
    } else {
      out += char;
    }
  }
  out = out.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return { text: out, script, changed: out !== text };
}
