/**
 * Music slice 24 pure logic: accessibility & input
 * (.agents/requirements/music-accessibility.md). Prefs, colour-blind-safe
 * palettes, WCAG contrast maths, keyboard list model, EN/CS/SK voice
 * command parsing and caption parsing (WebVTT/SRT/Podcasting 2.0
 * transcript JSON/plain). No DOM here so the panel, the server
 * procedures and the tests share one engine.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type MusicPaletteId = 'artwork' | 'accent' | 'okabe-ito' | 'tol-bright' | 'monochrome';
export type MusicMotionPref = 'system' | 'reduced' | 'full';

export interface MusicAccessibilityPrefs {
  announceTrackChanges: boolean;
  largeTargets: boolean;
  highContrastText: boolean;
  palette: MusicPaletteId;
  motion: MusicMotionPref;
  captionsEnabled: boolean;
}

export const DEFAULT_ACCESSIBILITY_PREFS: MusicAccessibilityPrefs = {
  announceTrackChanges: true,
  largeTargets: false,
  highContrastText: false,
  palette: 'artwork',
  motion: 'system',
  captionsEnabled: true,
};

export const PALETTE_IDS: MusicPaletteId[] = [
  'artwork',
  'accent',
  'okabe-ito',
  'tol-bright',
  'monochrome',
];

export function parseAccessibilityPrefs(raw: string | null | undefined): MusicAccessibilityPrefs {
  if (!raw) return { ...DEFAULT_ACCESSIBILITY_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<MusicAccessibilityPrefs>;
    return {
      announceTrackChanges: parsed.announceTrackChanges !== false,
      largeTargets: parsed.largeTargets === true,
      highContrastText: parsed.highContrastText === true,
      palette: PALETTE_IDS.includes(parsed.palette as MusicPaletteId)
        ? (parsed.palette as MusicPaletteId)
        : 'artwork',
      motion: parsed.motion === 'reduced' || parsed.motion === 'full' ? parsed.motion : 'system',
      captionsEnabled: parsed.captionsEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_ACCESSIBILITY_PREFS };
  }
}

/**
 * Colour-blind-safe qualitative palettes. Okabe–Ito and Paul Tol
 * "bright" are the published sets designed to stay distinguishable
 * under deuteranopia/protanopia/tritanopia; monochrome encodes value
 * in luminance only, which every form of colour vision preserves.
 */
export const COLOURBLIND_PALETTES: Record<
  Exclude<MusicPaletteId, 'artwork' | 'accent'>,
  string[]
> = {
  'okabe-ito': ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00', '#CC79A7'],
  'tol-bright': ['#4477AA', '#EE6677', '#228833', '#CCBB44', '#66CCEE', '#AA3377', '#BBBBBB'],
  monochrome: ['#0B1D33', '#14406E', '#1D5FA8', '#2E86DE', '#6FB3F2', '#A9D3F7', '#E3F1FD'],
};

export function isColourblindPalette(
  palette: MusicPaletteId,
): palette is Exclude<MusicPaletteId, 'artwork' | 'accent'> {
  return palette === 'okabe-ito' || palette === 'tol-bright' || palette === 'monochrome';
}

/** Sample a palette at fraction 0..1 (nearest swatch, clamped). */
export function paletteColourAt(palette: MusicPaletteId, fraction: number): string {
  if (!isColourblindPalette(palette)) return '#888888';
  const colours = COLOURBLIND_PALETTES[palette];
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  return colours[Math.min(colours.length - 1, Math.floor(clamped * colours.length))] as string;
}

// --- WCAG contrast -------------------------------------------------------

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) {
    const short = /^#?([0-9a-f]{3})$/i.exec(hex.trim());
    if (!short) return null;
    const [r, g, b] = [...(short[1] as string)].map((c) => parseInt(c + c, 16));
    return { r: r as number, g: g as number, b: b as number };
  }
  const value = parseInt(match[1] as string, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const channel = (value: number) => {
    const srgb = value / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** WCAG 2.x contrast ratio 1..21 between two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [lighter, darker] = la >= lb ? [la, lb] : [lb, la];
  return (lighter + 0.05) / (darker + 0.05);
}

/** Black or white text, whichever reads better on `background`. */
export function bestTextOn(background: string): { colour: '#000000' | '#FFFFFF'; ratio: number } {
  const onBlack = contrastRatio(background, '#000000');
  const onWhite = contrastRatio(background, '#FFFFFF');
  return onBlack >= onWhite
    ? { colour: '#000000', ratio: onBlack }
    : { colour: '#FFFFFF', ratio: onWhite };
}

function blendHex(base: string, overlay: string, opacity: number): string {
  const a = hexToRgb(base) ?? { r: 0, g: 0, b: 0 };
  const b = hexToRgb(overlay) ?? { r: 0, g: 0, b: 0 };
  const mix = (x: number, y: number) => Math.round(x + (y - x) * opacity);
  const hex = (value: number) => value.toString(16).padStart(2, '0');
  return `#${hex(mix(a.r, b.r))}${hex(mix(a.g, b.g))}${hex(mix(a.b, b.b))}`;
}

/**
 * Opacity of a scrim (opposite of the text colour) over `background`
 * so `text` reaches `target` contrast. 0 when it already does.
 */
export function scrimOpacityForContrast(
  background: string,
  text: '#000000' | '#FFFFFF',
  target = 4.5,
): number {
  if (contrastRatio(background, text) >= target) return 0;
  const scrim = text === '#FFFFFF' ? '#000000' : '#FFFFFF';
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (contrastRatio(blendHex(background, scrim, mid), text) >= target) high = mid;
    else low = mid;
  }
  return Math.ceil(high * 100) / 100;
}

// --- Keyboard list model -------------------------------------------------

/**
 * Roving-index movement for track lists. Returns the new index, or
 * the current one for keys the list does not own. Clamped, no wrap:
 * wrapping in a 10k list loses the user's place.
 */
export function nextListIndex(current: number, key: string, count: number, pageSize = 10): number {
  if (count <= 0) return -1;
  const from = Math.min(count - 1, Math.max(0, current));
  switch (key) {
    case 'ArrowDown':
      return Math.min(count - 1, from + 1);
    case 'ArrowUp':
      return Math.max(0, from - 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    case 'PageDown':
      return Math.min(count - 1, from + Math.max(1, pageSize));
    case 'PageUp':
      return Math.max(0, from - Math.max(1, pageSize));
    default:
      return from;
  }
}

export function foldDiacritics(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** First label starting with `query` after `from`, wrapping once; -1 if none. */
export function typeaheadIndex(labels: string[], query: string, from = -1): number {
  const folded = foldDiacritics(query);
  if (!folded || !labels.length) return -1;
  for (let step = 1; step <= labels.length; step++) {
    const index = (from + step) % labels.length;
    if (foldDiacritics(labels[index] as string).startsWith(folded)) return index;
  }
  return -1;
}

// --- Reduced motion ------------------------------------------------------

export function reducedMotionDecision(
  pref: MusicMotionPref,
  systemReduced: boolean,
): { reduced: boolean; fpsCap: number } {
  const reduced = pref === 'reduced' ? true : pref === 'full' ? false : systemReduced;
  return { reduced, fpsCap: reduced ? 12 : 0 };
}

// --- Voice commands ------------------------------------------------------

export type MusicVoiceCommand =
  | { kind: 'play' }
  | { kind: 'pause' }
  | { kind: 'next' }
  | { kind: 'previous' }
  | { kind: 'shuffle' }
  | { kind: 'repeat' }
  | { kind: 'volume-up' }
  | { kind: 'volume-down' }
  | { kind: 'set-volume'; percent: number }
  | { kind: 'seek'; seconds: number }
  | { kind: 'whats-playing' }
  | { kind: 'play-query'; query: string };

export const VOICE_EXACT: Record<string, MusicVoiceCommand> = {};
function voiceWords(words: string[], command: MusicVoiceCommand) {
  for (const word of words) VOICE_EXACT[foldDiacritics(word)] = command;
}
voiceWords(['play', 'resume', 'continue', 'hraj', 'prehraj', 'pokračuj', 'pokracuj'], {
  kind: 'play',
});
voiceWords(['pause', 'stop', 'pauza', 'pozastav', 'zastav', 'stopni'], { kind: 'pause' });
voiceWords(
  ['next', 'skip', 'next track', 'next song', 'další', 'ďalšia', 'dalšia skladba', 'preskoč'],
  {
    kind: 'next',
  },
);
voiceWords(['previous', 'back', 'previous track', 'předchozí', 'predchádzajúca', 'späť', 'zpět'], {
  kind: 'previous',
});
voiceWords(['shuffle', 'náhodně', 'náhodne', 'zamíchej', 'zamiešaj'], { kind: 'shuffle' });
voiceWords(['repeat', 'opakuj', 'opakovať'], { kind: 'repeat' });
voiceWords(['volume up', 'louder', 'hlasitěji', 'hlasnejšie', 'pridej hlasitost'], {
  kind: 'volume-up',
});
voiceWords(['volume down', 'quieter', 'tišeji', 'tichšie', 'uber hlasitost'], {
  kind: 'volume-down',
});
voiceWords(
  ["what's playing", 'what is playing', 'now playing', 'co hraje', 'čo hrá', 'čo sa hrá'],
  { kind: 'whats-playing' },
);

/**
 * Deterministic EN/CS/SK voice-command parser. Exact transport words,
 * `volume N` / `hlasitost N`, `seek forward/back N (seconds)`,
 * `play <query>` / `hraj <query>` library search. Unknown → null.
 */
export function parseVoiceCommand(raw: string): MusicVoiceCommand | null {
  const text = foldDiacritics(raw).replace(/[.!?]+$/, '');
  if (!text) return null;
  const exact = VOICE_EXACT[text];
  if (exact) return exact;

  const volume = /^(?:volume|hlasitost)\s+(?:to\s+)?(\d{1,3})(?:\s*(?:%|percent|procent))?$/.exec(
    text,
  );
  if (volume) return { kind: 'set-volume', percent: Math.min(100, Number(volume[1])) };

  const seek =
    /^(?:seek|skip|posun)\s+(forward|back|dopredu|dopredu|dozadu|spat|zpet)?\s*(\d{1,4})?\s*(?:seconds?|sekund|s)?$/.exec(
      text,
    );
  if (seek && (seek[1] || seek[2])) {
    const back = ['back', 'dozadu', 'spat', 'zpet'].includes(seek[1] ?? '');
    const amount = seek[2] ? Number(seek[2]) : 15;
    return { kind: 'seek', seconds: back ? -amount : amount };
  }

  const playQuery = /^(?:play|hraj|prehraj|pust|pusti)\s+(.+)$/.exec(text);
  if (playQuery) {
    const query = (playQuery[1] as string).trim();
    if (query && !VOICE_EXACT[query]) return { kind: 'play-query', query };
  }
  return null;
}

export const VOICE_COMMAND_EXAMPLES = [
  'play',
  'pause',
  'next',
  'previous',
  'shuffle',
  'volume 40',
  'seek forward 30',
  "what's playing",
  'play Yzomandias',
  'hraj Yzomandias',
  'pauza',
  'ďalšia',
];

export const MUSIC_KEYBOARD_MAP = [
  { keys: '↑ / ↓', action: 'move' },
  { keys: 'Home / End', action: 'first-last' },
  { keys: 'PageUp / PageDown', action: 'page' },
  { keys: 'Enter / Space', action: 'play-focused' },
  { keys: 'a–z', action: 'typeahead' },
] as const;

// --- Captions ------------------------------------------------------------

export interface CaptionCue {
  startSec: number;
  endSec: number;
  text: string;
  speaker: string;
}

export type CaptionFormat = 'vtt' | 'srt' | 'json' | 'plain';

export const MAX_CUES = 5000;

function stripCaptionMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^}]+\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTimestamp(value: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(value.trim());
  if (!match) return null;
  const [, hours, minutes, seconds, millis] = match;
  return (
    Number(hours ?? 0) * 3600 +
    Number(minutes) * 60 +
    Number(seconds) +
    Number((millis as string).padEnd(3, '0')) / 1000
  );
}

function parseTimedBlocks(text: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const timingAt = lines.findIndex((line) => line.includes('-->'));
    if (timingAt < 0) continue;
    const [startRaw, endRaw] = (lines[timingAt] as string).split('-->');
    const startSec = parseTimestamp(startRaw ?? '');
    const endSec = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (startSec === null || endSec === null) continue;
    let body = lines.slice(timingAt + 1).join(' ');
    let speaker = '';
    const voice = /<v\s+([^>]+)>/.exec(body);
    if (voice) speaker = (voice[1] as string).trim();
    body = stripCaptionMarkup(body);
    if (!body) continue;
    cues.push({ startSec, endSec: Math.max(endSec, startSec), text: body, speaker });
    if (cues.length >= MAX_CUES) break;
  }
  return cues;
}

function parseTranscriptJson(text: string): CaptionCue[] | null {
  try {
    const parsed = JSON.parse(text) as {
      segments?: Array<{
        startTime?: number;
        endTime?: number;
        body?: string | undefined;
        text?: string | undefined;
        speaker?: string;
      }>;
    };
    if (!Array.isArray(parsed.segments)) return null;
    const cues: CaptionCue[] = [];
    for (const segment of parsed.segments.slice(0, MAX_CUES)) {
      const body = stripCaptionMarkup(String(segment.body ?? segment.text ?? ''));
      if (!body) continue;
      const startSec = Math.max(0, Number(segment.startTime ?? 0) || 0);
      const endSec = Math.max(startSec, Number(segment.endTime ?? startSec) || startSec);
      cues.push({ startSec, endSec, text: body, speaker: String(segment.speaker ?? '') });
    }
    return cues;
  } catch (error) {
    ignoreCaughtError(
      'parse transcript json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

export function parseCaptions(raw: string): { format: CaptionFormat; cues: CaptionCue[] } {
  const text = raw.replace(/^﻿/, '').trim();
  if (!text) return { format: 'plain', cues: [] };
  if (text.startsWith('{') || text.startsWith('[')) {
    const cues = parseTranscriptJson(text);
    if (cues) return { format: 'json', cues: sortCues(cues) };
  }
  if (/^WEBVTT/i.test(text)) return { format: 'vtt', cues: sortCues(parseTimedBlocks(text)) };
  if (text.includes('-->')) return { format: 'srt', cues: sortCues(parseTimedBlocks(text)) };
  const plain = stripCaptionMarkup(text).slice(0, 200_000);
  return {
    format: 'plain',
    cues: plain ? [{ startSec: 0, endSec: 0, text: plain, speaker: '' }] : [],
  };
}

function sortCues(cues: CaptionCue[]): CaptionCue[] {
  return [...cues].sort((a, b) => a.startSec - b.startSec);
}

/** Index of the cue covering `positionSec`, else the last cue before it; -1 before the first. */
export function activeCueIndex(cues: CaptionCue[], positionSec: number): number {
  let low = 0;
  let high = cues.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if ((cues[mid] as CaptionCue).startSec <= positionSec) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}
