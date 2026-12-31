import { DEFAULT_TRACK_DISPLAY, type TrackChangesDisplay } from './review-session';

export function normalizeTrackDisplay(raw: unknown): TrackChangesDisplay {
  const r = (raw ?? {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: T[], fallback: T): T =>
    allowed.includes(v as T) ? (v as T) : fallback;
  return {
    insertions: pick(
      r.insertions,
      ['underline', 'colour-only', 'hidden'],
      DEFAULT_TRACK_DISPLAY.insertions,
    ),
    deletions: pick(
      r.deletions,
      ['strikethrough', 'balloon', 'hidden'],
      DEFAULT_TRACK_DISPLAY.deletions,
    ),
    formatting: pick(
      r.formatting,
      ['balloon', 'inline', 'hidden'],
      DEFAULT_TRACK_DISPLAY.formatting,
    ),
    balloons: r.balloons !== false && DEFAULT_TRACK_DISPLAY.balloons,
    colourByAuthor: r.colourByAuthor !== false && DEFAULT_TRACK_DISPLAY.colourByAuthor,
  };
}
