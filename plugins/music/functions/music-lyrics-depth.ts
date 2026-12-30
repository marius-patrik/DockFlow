/**
 * Music lyrics depth (slice 40, .agents/notes/plans/music-lyrics-depth.md).
 * Pure engine: enhanced (A2 word-tag) LRC parsing, karaoke word
 * progress, embedded-tag and sidecar extraction, translation
 * alignment, romanisation, availability badges, snippet sharing
 * and lyrics save planning. No I/O, no new dependency.
 */
export interface LyricWord {
  atMs: number;
  text: string;
}
export interface LyricLine {
  atMs: number;
  text: string;
  words: LyricWord[];
}
export interface ParsedLyrics {
  metadata: Record<string, string>;
  offsetMs: number;
  lines: LyricLine[];
  plainLines: string[];
  synced: boolean;
  wordSynced: boolean;
}
export const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
export const WORD_STAMP = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
export const META_TAG = /^\[([a-zA-Z#]+):([^\]]*)\]\s*$/;
export const EMBEDDED_FIELDS = [
  'SYLT',
  'USLT',
  'LYRICS',
  'UNSYNCEDLYRICS',
  'UNSYNCED LYRICS',
  '©lyr',
  'lyrics',
  'embeddedLyrics',
] as const;
export interface AlignedLyricPair {
  primary: string;
  translation: string | null;
  atMs: number | null;
}
export const CYRILLIC: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  є: 'ye',
  і: 'i',
  ї: 'yi',
  ґ: 'g',
};
export const GREEK: Record<string, string> = {
  α: 'a',
  β: 'v',
  γ: 'g',
  δ: 'd',
  ε: 'e',
  ζ: 'z',
  η: 'i',
  θ: 'th',
  ι: 'i',
  κ: 'k',
  λ: 'l',
  μ: 'm',
  ν: 'n',
  ξ: 'x',
  ο: 'o',
  π: 'p',
  ρ: 'r',
  σ: 's',
  ς: 's',
  τ: 't',
  υ: 'y',
  φ: 'f',
  χ: 'ch',
  ψ: 'ps',
  ω: 'o',
};
export type LyricsScript = 'latin' | 'cyrillic' | 'greek' | 'cjk' | 'other' | 'none';
