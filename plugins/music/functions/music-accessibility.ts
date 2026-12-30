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
export { nextListIndex } from '../../cad/functions/accessibility';
export { typeaheadIndex } from '../../cad/functions/accessibility';
export { foldDiacritics } from '../../../packages/lib/src/fold-diacritics';
