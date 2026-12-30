import type { Board } from './board';

export const trackLength = (t: Board['tracks'][number]) =>
  Math.hypot(t.end[0] - t.start[0], t.end[1] - t.start[1]);
