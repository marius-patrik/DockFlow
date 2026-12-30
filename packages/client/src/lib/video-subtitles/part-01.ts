export type SubtitleFormat = 'srt' | 'vtt' | 'ass' | 'sub' | 'sbv' | 'ttml' | 'mpl2';

export const SUBTITLE_EXTENSIONS = [
  '.srt',
  '.vtt',
  '.ass',
  '.ssa',
  '.sub',
  '.sbv',
  '.ttml',
  '.mpl2',
] as const;

export const SUBTITLE_CHARSETS = [
  'utf-8',
  'windows-1250',
  'windows-1252',
  'iso-8859-1',
  'iso-8859-2',
  'windows-1251',
  'windows-1256',
  'shift_jis',
  'euc-kr',
  'gb18030',
  'utf-16le',
  'utf-16be',
] as const;

export type SubtitleCharset = (typeof SUBTITLE_CHARSETS)[number];

export interface SubtitleCandidate {
  name: string;
  language: string | null;
  forced: boolean;
  sdh: boolean;
  score: number;
}

export const LANGUAGE_ALIASES: Record<string, string> = {
  eng: 'en',
  english: 'en',
  ces: 'cs',
  cze: 'cs',
  czech: 'cs',
  slk: 'sk',
  slo: 'sk',
  slovak: 'sk',
  deu: 'de',
  ger: 'de',
  german: 'de',
  fra: 'fr',
  fre: 'fr',
  spa: 'es',
  ita: 'it',
  pol: 'pl',
  hun: 'hu',
  nld: 'nl',
  por: 'pt',
  rus: 'ru',
  ukr: 'uk',
  jpn: 'ja',
  kor: 'ko',
  zho: 'zh',
  chi: 'zh',
  ara: 'ar',
  heb: 'he',
  hin: 'hi',
};

export interface SubtitleTrackInfo {
  index: number;
  codec: string;
  language: string | null;
  title: string | null;
  isDefault: boolean;
  isForced: boolean;
  bitmap?: boolean;
}

export interface SubtitlePreferences {
  /** Ordered preferred languages; empty = no auto-select. */
  languages: string[];
  /** Prefer forced-narrative tracks in a preferred language. */
  preferForced: boolean;
  /** Prefer SDH/CC tracks. */
  preferSdh: boolean;
  /** Never auto-select bitmap tracks (they need burn-in). */
  skipBitmap: boolean;
}

export const DEFAULT_SUBTITLE_PREFERENCES: SubtitlePreferences = {
  languages: [],
  preferForced: false,
  preferSdh: false,
  skipBitmap: true,
};

export interface SubtitleStyle {
  fontFamily: string;
  fontSizePercent: number;
  color: string;
  backgroundColor: string;
  backgroundOpacity: number;
  outlineColor: string;
  outlineWidthPx: number;
  bold: boolean;
  /** Vertical offset from the bottom safe area, percent of height. */
  bottomOffsetPercent: number;
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  fontFamily: 'system-ui, sans-serif',
  fontSizePercent: 100,
  color: '#ffffff',
  backgroundColor: '#000000',
  backgroundOpacity: 0.55,
  outlineColor: '#000000',
  outlineWidthPx: 1,
  bold: false,
  bottomOffsetPercent: 4,
};

export const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'ug']);

export interface CueIssue {
  index: number;
  message: string;
}
