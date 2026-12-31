import type { DisplayState } from './video-display';

export function stepZoom(state: DisplayState, direction: 1 | -1): DisplayState {
  const stops = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8];
  const current = stops.reduce(
    (best, stop) => (Math.abs(stop - state.zoom) < Math.abs(best - state.zoom) ? stop : best),
    1,
  );
  const index = Math.min(stops.length - 1, Math.max(0, stops.indexOf(current) + direction));
  return { ...state, zoom: stops[index] ?? 1 };
}
