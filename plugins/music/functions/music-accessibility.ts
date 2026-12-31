/**
 * Music slice 24 pure logic: accessibility & input
 * (.agents/notes/requirements/music-accessibility.md). Prefs, colour-blind-safe
 * palettes, WCAG contrast maths, keyboard list model, EN/CS/SK voice
 * command parsing and caption parsing (WebVTT/SRT/Podcasting 2.0
 * transcript JSON/plain). No DOM here so the panel, the server
 * procedures and the tests share one engine.
 */
import { foldDiacritics } from '@dockflow/lib/fold-diacritics';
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
export { foldDiacritics } from '../../../packages/lib/src/fold-diacritics';
export { nextListIndex, typeaheadIndex } from '../../cad/functions/accessibility';

// Restored from origin/dev (packages/client/src/lib/music-accessibility.ts):
// the strangler copy kept types/constants but dropped these bodies,
// which music components import from this module.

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

export function relativeLuminance(hex: string): number {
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

export function blendHex(base: string, overlay: string, opacity: number): string {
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

export function reducedMotionDecision(
  pref: MusicMotionPref,
  systemReduced: boolean,
): { reduced: boolean; fpsCap: number } {
  const reduced = pref === 'reduced' ? true : pref === 'full' ? false : systemReduced;
  return { reduced, fpsCap: reduced ? 12 : 0 };
}
