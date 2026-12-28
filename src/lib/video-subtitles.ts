/**
 * Video slice 10 (parity §7 Subtitles & Captions): pure subtitle logic.
 * Format parsing/serialising (SRT, WebVTT, ASS/SSA, MicroDVD/SubViewer
 * SUB, SBV, TTML, MPL2), legacy-encoding detection, auto-load filename
 * matching, track preference selection (language/forced/SDH), text
 * styling preferences, cue editor operations and OpenSubtitles-class
 * provider hash + result ranking. Server I/O lives in
 * src/server/video-subtitles.ts; rendering in the Video panel.
 */
import type { Cue } from './video-more';

export type { Cue };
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

export function isSubtitleFileName(name: string): boolean {
  return SUBTITLE_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));
}

export function detectSubtitleFormat(name: string, content = ''): SubtitleFormat | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.srt')) return 'srt';
  if (lower.endsWith('.vtt')) return 'vtt';
  if (lower.endsWith('.ass') || lower.endsWith('.ssa')) return 'ass';
  if (lower.endsWith('.sbv')) return 'sbv';
  if (lower.endsWith('.ttml') || lower.endsWith('.dfxp')) return 'ttml';
  if (lower.endsWith('.mpl2')) return 'mpl2';
  if (lower.endsWith('.sub')) return 'sub';
  const head = content.slice(0, 2048);
  if (/^\uFEFF?WEBVTT/.test(head)) return 'vtt';
  if (/\[Script Info\]|\[Events\]/i.test(head)) return 'ass';
  if (/<tt[\s>]|ttml/i.test(head)) return 'ttml';
  if (/^\{\d+\}\{\d+\}/m.test(head)) return 'sub';
  if (/^\[\d+\]\[\d+\]/m.test(head)) return 'mpl2';
  if (/^\d+:\d{2}:\d{2}\.\d{3},/m.test(head)) return 'sbv';
  if (/-->/m.test(head)) return 'srt';
  return null;
}

// ------------------------------------------------------------ encoding --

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

/** Detect charset from BOM / UTF-8 validity / legacy-byte heuristics. */
export function detectSubtitleCharset(bytes: Uint8Array): SubtitleCharset {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  // UTF-16 without BOM: NULs concentrated on one side.
  let evenNul = 0;
  let oddNul = 0;
  const sample = Math.min(bytes.length, 4096);
  for (let i = 0; i < sample; i++) {
    if (bytes[i] === 0) i % 2 === 0 ? evenNul++ : oddNul++;
  }
  if (oddNul > sample / 8 && evenNul === 0) return 'utf-16le';
  if (evenNul > sample / 8 && oddNul === 0) return 'utf-16be';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return 'utf-8';
  } catch {
    // Central-European legacy SRTs (CS/SK/PL/HU) are the common case for
    // this app's locales; windows-1250 covers them. Callers can override.
    return 'windows-1250';
  }
}

export function decodeSubtitleBytes(
  bytes: Uint8Array,
  charset?: string | null,
): { text: string; charset: string; detected: boolean } {
  const chosen =
    charset && (SUBTITLE_CHARSETS as readonly string[]).includes(charset)
      ? charset
      : detectSubtitleCharset(bytes);
  const text = new TextDecoder(chosen).decode(bytes).replace(/^\uFEFF/, '');
  return { text, charset: chosen, detected: !charset };
}

// -------------------------------------------------------------- parsing --

function cleanText(raw: string): string {
  return raw
    .replace(/\\N/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

function hms(h: string | undefined, m: string, s: string, frac: string): number {
  return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(frac.padEnd(3, '0')) / 1000;
}

function parseSrtVtt(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of content.replace(/\r\n?/g, '\n').split(/\n\n+/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => line.includes('-->'));
    if (at < 0) continue;
    const match =
      /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/.exec(
        lines[at]!,
      );
    if (!match) continue;
    const text = cleanText(lines.slice(at + 1).join('\n'));
    if (text)
      cues.push({
        startSec: hms(match[1], match[2]!, match[3]!, match[4]!),
        endSec: hms(match[5], match[6]!, match[7]!, match[8]!),
        text,
      });
  }
  return cues;
}

function assTime(raw: string): number | null {
  const match = /^(\d+):(\d{2}):(\d{2})\.(\d{1,2})$/.exec(raw.trim());
  return match ? hms(match[1], match[2]!, match[3]!, match[4]!.padEnd(3, '0')) : null;
}

function parseAss(content: string): Cue[] {
  const cues: Cue[] = [];
  let fields: string[] = [
    'layer',
    'start',
    'end',
    'style',
    'name',
    'marginl',
    'marginr',
    'marginv',
    'effect',
    'text',
  ];
  for (const line of content.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^Format:/i.test(line)) {
      fields = line
        .slice(7)
        .split(',')
        .map((f) => f.trim().toLowerCase());
      continue;
    }
    if (!/^Dialogue:/i.test(line)) continue;
    const rest = line.slice(9);
    const parts: string[] = [];
    let current = '';
    for (const ch of rest) {
      if (ch === ',' && parts.length < fields.length - 1) {
        parts.push(current);
        current = '';
      } else current += ch;
    }
    parts.push(current);
    const get = (name: string) => parts[fields.indexOf(name)] ?? '';
    const startSec = assTime(get('start'));
    const endSec = assTime(get('end'));
    const text = cleanText(get('text'));
    if (startSec !== null && endSec !== null && text) cues.push({ startSec, endSec, text });
  }
  return cues;
}

function parseMicroDvd(content: string, fps = 25): Cue[] {
  const cues: Cue[] = [];
  for (const line of content.split(/\r?\n/)) {
    const match = /^\{(\d+)\}\{(\d*)\}(.*)$/.exec(line.trim());
    if (!match) continue;
    const startFrame = Number(match[1]);
    const endFrame = match[2] ? Number(match[2]) : startFrame + fps * 3;
    const text = cleanText(match[3]!.replace(/\|/g, '\n'));
    if (text) cues.push({ startSec: startFrame / fps, endSec: endFrame / fps, text });
  }
  return cues;
}

function parseSubViewer(content: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = content.replace(/\r\n?/g, '\n').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    const match = /^(\d+):(\d{2}):(\d{2})\.(\d{1,3}),(\d+):(\d{2}):(\d{2})\.(\d{1,3})/.exec(
      lines[0] ?? '',
    );
    if (!match) continue;
    const text = cleanText(
      lines
        .slice(1)
        .join('\n')
        .replace(/\[br\]/gi, '\n'),
    );
    if (text)
      cues.push({
        startSec: hms(match[1], match[2]!, match[3]!, match[4]!),
        endSec: hms(match[5], match[6]!, match[7]!, match[8]!),
        text,
      });
  }
  return cues;
}

function parseSbv(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of content.replace(/\r\n?/g, '\n').split(/\n\n+/)) {
    const lines = block.split('\n').filter((l) => l.trim());
    const match = /^(\d+):(\d{2}):(\d{2})\.(\d{1,3}),(\d+):(\d{2}):(\d{2})\.(\d{1,3})/.exec(
      lines[0] ?? '',
    );
    if (!match) continue;
    const text = cleanText(lines.slice(1).join('\n'));
    if (text)
      cues.push({
        startSec: hms(match[1], match[2]!, match[3]!, match[4]!),
        endSec: hms(match[5], match[6]!, match[7]!, match[8]!),
        text,
      });
  }
  return cues;
}

function ttmlTime(raw: string): number | null {
  const clock = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(raw.trim());
  if (clock) return hms(clock[1], clock[2]!, clock[3]!, clock[4] ?? '0');
  const offset = /^([\d.]+)(h|m|s|ms|f)$/.exec(raw.trim());
  if (!offset) return null;
  const value = Number(offset[1]);
  const factor = { h: 3600, m: 60, s: 1, ms: 0.001, f: 1 / 25 }[offset[2] as 'h'] ?? 1;
  return value * factor;
}

function parseTtml(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const match of content.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const attrs = match[1]!;
    const begin = /\bbegin="([^"]+)"/.exec(attrs)?.[1];
    const end = /\bend="([^"]+)"/.exec(attrs)?.[1];
    const dur = /\bdur="([^"]+)"/.exec(attrs)?.[1];
    const startSec = begin ? ttmlTime(begin) : null;
    if (startSec === null) continue;
    const endSec = end ? ttmlTime(end) : dur ? startSec + (ttmlTime(dur) ?? 3) : startSec + 3;
    const text = cleanText(match[2]!);
    if (text && endSec !== null) cues.push({ startSec, endSec, text });
  }
  return cues;
}

function parseMpl2(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const line of content.split(/\r?\n/)) {
    const match = /^\[(\d+)\]\[(\d+)\](.*)$/.exec(line.trim());
    if (!match) continue;
    const text = cleanText(match[3]!.replace(/\|/g, '\n'));
    if (text) cues.push({ startSec: Number(match[1]) / 10, endSec: Number(match[2]) / 10, text });
  }
  return cues;
}

/** Parse any supported external subtitle format into sorted cues. */
export function parseSubtitleText(
  content: string,
  format: SubtitleFormat,
  options: { fps?: number } = {},
): Cue[] {
  const cues =
    format === 'ass'
      ? parseAss(content)
      : format === 'sub'
        ? // SubViewer shares the .sub extension; its timing lines decide.
          /^\d+:\d{2}:\d{2}\.\d+,\d+:\d{2}:\d{2}/m.test(content)
          ? parseSubViewer(content)
          : parseMicroDvd(content, options.fps ?? 25)
        : format === 'sbv'
          ? parseSbv(content)
          : format === 'ttml'
            ? parseTtml(content)
            : format === 'mpl2'
              ? parseMpl2(content)
              : parseSrtVtt(content);
  return cues.filter((cue) => cue.endSec > cue.startSec).sort((a, b) => a.startSec - b.startSec);
}

// ---------------------------------------------------------- serialising --

function stamp(sec: number, separator: ',' | '.'): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${separator}${String(ms % 1000).padStart(3, '0')}`;
}

export function cuesToSrt(cues: Cue[]): string {
  return `${cues.map((cue, i) => `${i + 1}\n${stamp(cue.startSec, ',')} --> ${stamp(cue.endSec, ',')}\n${cue.text}`).join('\n\n')}\n`;
}

export function cuesToVtt(cues: Cue[]): string {
  return `WEBVTT\n\n${cues.map((cue) => `${stamp(cue.startSec, '.')} --> ${stamp(cue.endSec, '.')}\n${cue.text}`).join('\n\n')}\n`;
}

function assStamp(sec: number): string {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360_000);
  const m = Math.floor((cs % 360_000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

export function cuesToAss(cues: Cue[], title = 'Dockflow subtitles'): string {
  const header = [
    '[Script Info]',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Default,Arial,54,&H00FFFFFF,&H0000FFFF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,2,1,2,40,40,40,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n');
  const lines = cues.map(
    (cue) =>
      `Dialogue: 0,${assStamp(cue.startSec)},${assStamp(cue.endSec)},Default,,0,0,0,,${cue.text.replace(/\n/g, '\\N')}`,
  );
  return `${header}\n${lines.join('\n')}\n`;
}

export function cuesToFormat(cues: Cue[], format: 'srt' | 'vtt' | 'ass'): string {
  return format === 'vtt' ? cuesToVtt(cues) : format === 'ass' ? cuesToAss(cues) : cuesToSrt(cues);
}

// ------------------------------------------------------------- auto-load --

export interface SubtitleCandidate {
  name: string;
  language: string | null;
  forced: boolean;
  sdh: boolean;
  score: number;
}

const LANGUAGE_ALIASES: Record<string, string> = {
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

export function normalizeLanguage(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase().split(/[-_]/)[0]!;
  if (LANGUAGE_ALIASES[lower]) return LANGUAGE_ALIASES[lower];
  return /^[a-z]{2,3}$/.test(lower) ? lower : null;
}

function stem(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

/**
 * Rank external subtitle files beside a media file: exact stem match,
 * stem + language/forced/SDH suffixes, then same-directory files whose
 * name contains the media stem. Preferred languages break ties.
 */
export function rankAutoLoadCandidates(
  mediaName: string,
  fileNames: string[],
  preferredLanguages: string[] = [],
): SubtitleCandidate[] {
  const mediaStem = stem(mediaName).toLowerCase();
  const preferred = preferredLanguages.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  const candidates: SubtitleCandidate[] = [];
  for (const name of fileNames) {
    if (!isSubtitleFileName(name)) continue;
    const base = stem(name);
    const lower = base.toLowerCase();
    let score = -1;
    let suffix = '';
    if (lower === mediaStem) score = 100;
    else if (
      lower.startsWith(`${mediaStem}.`) ||
      lower.startsWith(`${mediaStem}-`) ||
      lower.startsWith(`${mediaStem}_`)
    ) {
      score = 90;
      suffix = lower.slice(mediaStem.length + 1);
    } else if (lower.includes(mediaStem)) score = 40;
    if (score < 0) continue;
    const tokens = suffix.split(/[.\-_ ]+/).filter(Boolean);
    const forced = tokens.includes('forced') || tokens.includes('foreign');
    const sdh = tokens.includes('sdh') || tokens.includes('cc') || tokens.includes('hi');
    const language =
      tokens.map((t) => normalizeLanguage(t)).find((l) => l && !['cc', 'hi'].includes(l)) ?? null;
    if (language) {
      const at = preferred.indexOf(language);
      score += at >= 0 ? 20 - at * 2 : 2;
    }
    if (forced) score -= 5;
    candidates.push({ name, language, forced, sdh, score });
  }
  return candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// -------------------------------------------------------- track choice --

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

export function isSdhTrack(track: Pick<SubtitleTrackInfo, 'title'>): boolean {
  return /\b(sdh|cc|closed captions?|hearing impaired|hi)\b/i.test(track.title ?? '');
}

/** Pick the track VLC-style rules would: preferred language first, then
 * forced/SDH preference, then the container default flag. */
export function chooseSubtitleTrack(
  tracks: SubtitleTrackInfo[],
  prefs: SubtitlePreferences,
): SubtitleTrackInfo | null {
  const usable = tracks.filter((t) => !(prefs.skipBitmap && t.bitmap));
  if (usable.length === 0) return null;
  const preferred = prefs.languages.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  let best: SubtitleTrackInfo | null = null;
  let bestScore = -Infinity;
  for (const track of usable) {
    let score = 0;
    const language = normalizeLanguage(track.language);
    const at = language ? preferred.indexOf(language) : -1;
    if (at >= 0) score += 100 - at * 10;
    else if (preferred.length > 0) score -= 50;
    if (track.isForced) score += prefs.preferForced ? 30 : -30;
    if (isSdhTrack(track)) score += prefs.preferSdh ? 20 : -10;
    if (track.isDefault) score += 5;
    if (score > bestScore) {
      bestScore = score;
      best = track;
    }
  }
  // With language preferences set, never auto-enable a wrong-language
  // track just because it is the container default.
  if (preferred.length > 0 && best && !preferred.includes(normalizeLanguage(best.language) ?? ''))
    return null;
  return best;
}

// -------------------------------------------------------------- styling --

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

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function normalizeSubtitleStyle(
  input: Partial<SubtitleStyle> | null | undefined,
): SubtitleStyle {
  const raw = input ?? {};
  const colour = (value: unknown, fallback: string) =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  return {
    fontFamily:
      typeof raw.fontFamily === 'string' && /^[\w\s,'"-]+$/.test(raw.fontFamily)
        ? raw.fontFamily.slice(0, 120)
        : DEFAULT_SUBTITLE_STYLE.fontFamily,
    fontSizePercent: clamp(raw.fontSizePercent ?? 100, 50, 300, 100),
    color: colour(raw.color, DEFAULT_SUBTITLE_STYLE.color),
    backgroundColor: colour(raw.backgroundColor, DEFAULT_SUBTITLE_STYLE.backgroundColor),
    backgroundOpacity: clamp(raw.backgroundOpacity ?? 0.55, 0, 1, 0.55),
    outlineColor: colour(raw.outlineColor, DEFAULT_SUBTITLE_STYLE.outlineColor),
    outlineWidthPx: clamp(raw.outlineWidthPx ?? 1, 0, 4, 1),
    bold: raw.bold === true,
    bottomOffsetPercent: clamp(raw.bottomOffsetPercent ?? 4, 0, 45, 4),
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** ::cue CSS for native WebVTT tracks, scoped to one video element. */
export function subtitleCueCss(selector: string, style: SubtitleStyle): string {
  const outline =
    style.outlineWidthPx > 0
      ? `text-shadow: ${style.outlineWidthPx}px 0 0 ${style.outlineColor}, -${style.outlineWidthPx}px 0 0 ${style.outlineColor}, 0 ${style.outlineWidthPx}px 0 ${style.outlineColor}, 0 -${style.outlineWidthPx}px 0 ${style.outlineColor};`
      : '';
  return `${selector}::cue { font-family: ${style.fontFamily}; font-size: ${style.fontSizePercent}%; color: ${style.color}; background-color: ${hexToRgba(style.backgroundColor, style.backgroundOpacity)}; font-weight: ${style.bold ? '700' : '400'}; ${outline} }`;
}

const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'ug']);
export function subtitleDirection(language: string | null | undefined): 'rtl' | 'ltr' {
  const normalized = normalizeLanguage(language);
  return normalized && RTL_LANGUAGES.has(normalized) ? 'rtl' : 'ltr';
}

// --------------------------------------------------------------- editor --

export interface CueIssue {
  index: number;
  message: string;
}

export function validateCues(cues: Cue[]): CueIssue[] {
  const issues: CueIssue[] = [];
  cues.forEach((cue, index) => {
    if (!cue.text.trim()) issues.push({ index, message: 'empty text' });
    if (cue.endSec <= cue.startSec) issues.push({ index, message: 'ends before it starts' });
    if (cue.endSec - cue.startSec > 10) issues.push({ index, message: 'longer than 10s' });
    const previous = cues[index - 1];
    if (previous && cue.startSec < previous.endSec)
      issues.push({ index, message: 'overlaps previous cue' });
    if (cue.text.split('\n').some((line) => line.length > 42))
      issues.push({ index, message: 'line longer than 42 characters' });
  });
  return issues;
}

export function shiftCues(cues: Cue[], deltaSec: number): Cue[] {
  return cues.map((cue) => ({
    ...cue,
    startSec: Math.max(0, cue.startSec + deltaSec),
    endSec: Math.max(0.1, cue.endSec + deltaSec),
  }));
}

export function splitCue(cues: Cue[], index: number, atSec?: number): Cue[] {
  const cue = cues[index];
  if (!cue) return cues;
  const at = atSec ?? (cue.startSec + cue.endSec) / 2;
  if (at <= cue.startSec || at >= cue.endSec) return cues;
  const words = cue.text.split(/\s+/);
  const ratio = (at - cue.startSec) / (cue.endSec - cue.startSec);
  const cut = Math.min(words.length - 1, Math.max(1, Math.round(words.length * ratio)));
  const first = { startSec: cue.startSec, endSec: at, text: words.slice(0, cut).join(' ') };
  const second = { startSec: at, endSec: cue.endSec, text: words.slice(cut).join(' ') };
  return [...cues.slice(0, index), first, second, ...cues.slice(index + 1)];
}

export function mergeCues(cues: Cue[], index: number): Cue[] {
  const cue = cues[index];
  const next = cues[index + 1];
  if (!cue || !next) return cues;
  const merged = {
    startSec: cue.startSec,
    endSec: next.endSec,
    text: `${cue.text}\n${next.text}`,
  };
  return [...cues.slice(0, index), merged, ...cues.slice(index + 2)];
}

export function editCue(cues: Cue[], index: number, patch: Partial<Cue>): Cue[] {
  return cues.map((cue, i) => {
    if (i !== index) return cue;
    const next = { ...cue, ...patch };
    next.startSec = Math.max(0, next.startSec);
    next.endSec = Math.max(next.startSec + 0.1, next.endSec);
    return next;
  });
}

// ------------------------------------------------------------- provider --

/**
 * OpenSubtitles movie hash: file size + sum of little-endian uint64
 * words of the first and last 64 KiB, modulo 2^64, hex padded.
 */
export function openSubtitlesHash(sizeBytes: number, head: Uint8Array, tail: Uint8Array): string {
  const mask = (1n << 64n) - 1n;
  let hash = BigInt(Math.trunc(sizeBytes)) & mask;
  const add = (chunk: Uint8Array) => {
    const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    for (let offset = 0; offset + 8 <= chunk.byteLength; offset += 8)
      hash = (hash + view.getBigUint64(offset, true)) & mask;
  };
  add(head.subarray(0, 65536));
  add(tail.subarray(0, 65536));
  return hash.toString(16).padStart(16, '0');
}

export interface ProviderSubtitleResult {
  fileId: number;
  language: string | null;
  release: string;
  downloads: number;
  rating: number;
  hearingImpaired: boolean;
  foreignPartsOnly: boolean;
  hashMatch: boolean;
}

export interface ProviderCredentials {
  apiKey: string | null;
  username: string | null;
  password: string | null;
}

export type ProviderCredentialSource = 'user' | 'server-env' | null;

export interface ProviderConfigStatus {
  /** Search needs only an API key. */
  searchConfigured: boolean;
  /** Download additionally needs the provider account login. */
  downloadConfigured: boolean;
  apiKeySource: ProviderCredentialSource;
  accountSource: ProviderCredentialSource;
  /** True when the caller has any credential saved on their account. */
  userConfigured: boolean;
}

const cleanCredential = (value: string | null | undefined, trim = true): string | null => {
  if (typeof value !== 'string') return null;
  const cleaned = trim ? value.trim() : value;
  return cleaned ? cleaned : null;
};

export function normalizeProviderCredentials(
  input: Partial<ProviderCredentials> | null | undefined,
): ProviderCredentials {
  return {
    apiKey: cleanCredential(input?.apiKey),
    username: cleanCredential(input?.username),
    password: cleanCredential(input?.password, false),
  };
}

/**
 * Merge a settings patch into saved credentials: `undefined` keeps the
 * saved value, an empty string clears that field, anything else sets it.
 * Lets the panel update one field without re-typing (or ever receiving)
 * the others.
 */
export function mergeProviderCredentials(
  existing: Partial<ProviderCredentials> | null | undefined,
  patch: Partial<Record<keyof ProviderCredentials, string | undefined>>,
): ProviderCredentials {
  const base = normalizeProviderCredentials(existing);
  const next = { ...base };
  for (const field of ['apiKey', 'username', 'password'] as const) {
    const value = patch[field];
    if (value === undefined) continue;
    next[field] = cleanCredential(value, field !== 'password');
  }
  return next;
}

/**
 * Resolve effective provider credentials. The user's own saved setting
 * wins per field; the server environment is only a fallback for
 * deployments that pre-configure a shared key. No key is hardcoded.
 */
export function resolveProviderCredentials(
  user: Partial<ProviderCredentials> | null | undefined,
  env: Partial<ProviderCredentials> | null | undefined,
): ProviderCredentials & { status: ProviderConfigStatus } {
  const own = normalizeProviderCredentials(user);
  const fallback = normalizeProviderCredentials(env);
  const pick = (field: keyof ProviderCredentials) => own[field] ?? fallback[field];
  const source = (field: keyof ProviderCredentials): ProviderCredentialSource =>
    own[field] ? 'user' : fallback[field] ? 'server-env' : null;
  const apiKey = pick('apiKey');
  const username = pick('username');
  const password = pick('password');
  const accountSource =
    username && password ? (own.username && own.password ? 'user' : 'server-env') : null;
  return {
    apiKey,
    username,
    password,
    status: {
      searchConfigured: apiKey !== null,
      downloadConfigured: apiKey !== null && username !== null && password !== null,
      apiKeySource: source('apiKey'),
      accountSource,
      userConfigured: Boolean(own.apiKey || own.username || own.password),
    },
  };
}

/** Status-only view: safe to return to the client, carries no secret. */
export function providerConfigStatus(
  user: Partial<ProviderCredentials> | null | undefined,
  env: Partial<ProviderCredentials> | null | undefined,
): ProviderConfigStatus {
  return resolveProviderCredentials(user, env).status;
}

export function rankProviderResults(
  results: ProviderSubtitleResult[],
  preferredLanguages: string[] = [],
  preferSdh = false,
): ProviderSubtitleResult[] {
  const preferred = preferredLanguages.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  const score = (result: ProviderSubtitleResult) => {
    let value = 0;
    if (result.hashMatch) value += 1000;
    const at = preferred.indexOf(normalizeLanguage(result.language) ?? '');
    if (at >= 0) value += 200 - at * 20;
    value += Math.min(100, Math.log10(result.downloads + 1) * 25);
    value += result.rating * 5;
    if (result.hearingImpaired) value += preferSdh ? 15 : -15;
    if (result.foreignPartsOnly) value -= 40;
    return value;
  };
  return [...results].sort((a, b) => score(b) - score(a));
}

// ------------------------------------------------- captions / teletext --

export interface CaptionStatus {
  cea608: boolean;
  cea708: boolean;
  teletext: boolean;
  embeddedFonts: Array<{ index: number; codec: string; title: string | null }>;
  notes: string[];
}

/** Classify CC/teletext/font facts from probe streams, stated plainly. */
export function captionStatus(
  streams: Array<{ index: number; kind: string; codec: string; title?: string | null }>,
): CaptionStatus {
  const cea608 = streams.some((s) => /eia_608|cea_608|ccaption/i.test(s.codec));
  const cea708 = streams.some((s) => /eia_708|cea_708/i.test(s.codec));
  const teletext = streams.some((s) => /teletext|dvb_teletext/i.test(s.codec));
  const embeddedFonts = streams
    .filter((s) => s.kind === 'attachment')
    .map((s) => ({ index: s.index, codec: s.codec, title: s.title ?? null }));
  const notes: string[] = [];
  if (cea608 || cea708)
    notes.push(
      'Closed captions are embedded in the video stream; extraction runs server-side when requested.',
    );
  if (teletext)
    notes.push(
      'Teletext subtitles are present; Dockflow states them here and extracts text pages server-side where ffmpeg exposes them.',
    );
  if (embeddedFonts.length > 0)
    notes.push(`${embeddedFonts.length} embedded font attachment(s) honoured by the ASS renderer.`);
  return { cea608, cea708, teletext, embeddedFonts, notes };
}
