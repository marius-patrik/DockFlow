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
