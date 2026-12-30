export const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/* Stop ------------------------------------------------------------------ */

export type StopBehaviour = 'keep-position' | 'clear-position';

/* Queue modes ----------------------------------------------------------- */

export type LoopMode = 'off' | 'one' | 'all';

/* OSD ------------------------------------------------------------------- */

export type OsdPosition = 'top-left' | 'top-center' | 'bottom-left' | 'bottom-center';

export interface OsdStyle {
  enabled: boolean;
  position: OsdPosition;
  durationMs: number;
  fontScale: number;
  opacity: number;
}

/* Timeline bookmarks ---------------------------------------------------- */

export interface TimelineBookmark {
  atSec: number;
  label: string;
}
