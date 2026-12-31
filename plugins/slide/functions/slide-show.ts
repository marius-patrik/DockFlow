export type ShowNavAction =
  | 'next'
  | 'previous'
  | 'first'
  | 'last'
  | 'black'
  | 'white'
  | 'pause'
  | 'end'
  | 'pen'
  | 'arrow'
  | 'eraser'
  | 'hidePointer'
  | 'none';

export interface RehearseSession {
  /** Per-slide elapsed ms, keyed by slide index. */
  timings: Record<number, number>;
  totalMs: number;
}

export interface ShowInkStroke {
  slideIndex: number;
  tool: 'pen' | 'highlighter';
  color: string;
  points: { x: number; y: number }[];
}
export { formatShowClock } from '../../../packages/client/src/lib/format-show-clock';
export { captionText } from '../../../packages/client/src/lib/caption-text';
export { keepShowInk } from '../../../packages/client/src/lib/keep-show-ink';
export { normalizeShowSettings } from '../../../packages/client/src/lib/normalize-show-settings';
export { rehearseKeep } from '../../../packages/client/src/lib/rehearse-keep';
export { showSequence } from '../../../packages/client/src/lib/show-sequence';
export { jumpToSlideNumber } from '../../../packages/client/src/lib/jump-to-slide-number';
export { showKeyAction } from '../../../packages/client/src/lib/show-key-action';
export { clearTimings } from '../../../packages/client/src/lib/clear-timings';
export { copyCustomShow } from '../../../packages/client/src/lib/copy-custom-show';
export { createCustomShow } from '../../../packages/client/src/lib/create-custom-show';
export { removeCustomShow } from '../../../packages/client/src/lib/remove-custom-show';
export { showSummary } from '../../../packages/client/src/lib/show-summary';
