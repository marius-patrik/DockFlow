/**
 * Video slice 35 (parity §32): And-More depth engine. Pure, junk-tolerant
 * decisions for multi-view, theatre mode, per-profile defaults, release
 * calendar, HDR analysis, smart-download and phone-remote pairing.
 * Profile defaults are data evaluated here — no profile special cases.
 */

export const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

export interface MultiViewCell {
  index: number;
  source: string;
  row: number;
  col: number;
  audioFocus: boolean;
  muted: boolean;
}

export interface VideoProfileDefaults {
  name: string;
  ratingsCap?: string | undefined;
  allowSout?: boolean | undefined;
  allowConvert?: boolean | undefined;
  maxVolume?: number | undefined;
  autoplay?: boolean | undefined;
}

export const RATING_ORDER = ['G', 'PG', 'PG-13', 'R', 'NC-17'];

export interface TrackedEpisode {
  show: string;
  season: number;
  episode: number;
  airDate: string;
}

export const REMOTE_COMMANDS = [
  'play',
  'pause',
  'seek',
  'next',
  'previous',
  'volume',
  'mute',
  'fullscreen',
  'queue-add',
] as const;
