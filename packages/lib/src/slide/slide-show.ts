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
export { captionText } from '@dockflow/lib/caption-text';
export { clearTimings } from '@dockflow/lib/clear-timings';
export { copyCustomShow } from '@dockflow/lib/copy-custom-show';
export { createCustomShow } from '@dockflow/lib/create-custom-show';
export { formatShowClock } from '@dockflow/lib/format-show-clock';
export { jumpToSlideNumber } from '@dockflow/lib/jump-to-slide-number';
export { keepShowInk } from '@dockflow/lib/keep-show-ink';
export { normalizeShowSettings } from '@dockflow/lib/normalize-show-settings';
export { rehearseKeep } from '@dockflow/lib/rehearse-keep';
export { removeCustomShow } from '@dockflow/lib/remove-custom-show';
export { showKeyAction } from '@dockflow/lib/show-key-action';
export { showSequence } from '@dockflow/lib/show-sequence';
export { showSummary } from '@dockflow/lib/show-summary';
