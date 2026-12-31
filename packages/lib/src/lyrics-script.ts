import type { LyricsScript } from '@dockflow/lib/music-lyrics-depth';

/** Dominant script of a lyrics text, for the romanisation toggle. */
export function lyricsScript(text: string): LyricsScript {
  const counts: Record<LyricsScript, number> = {
    latin: 0,
    cyrillic: 0,
    greek: 0,
    cjk: 0,
    other: 0,
    none: 0,
  };
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if ((code >= 0x41 && code <= 0x24f) || (code >= 0x1e00 && code <= 0x1eff)) counts.latin += 1;
    else if (code >= 0x400 && code <= 0x4ff) counts.cyrillic += 1;
    else if (code >= 0x370 && code <= 0x3ff) counts.greek += 1;
    else if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3040 && code <= 0x30ff) ||
      (code >= 0xac00 && code <= 0xd7af)
    ) {
      counts.cjk += 1;
    } else if (/\p{L}/u.test(char)) counts.other += 1;
  }
  const best = (Object.entries(counts) as Array<[LyricsScript, number]>)
    .filter(([script]) => script !== 'none')
    .sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : 'none';
}
