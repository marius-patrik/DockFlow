import { ZOOM_CYCLE } from './video-hotkeys';

/** Next zoom in the VLC cycle (1× → 2× → 4× → 0.5× → 1×). */
export function nextZoom(zoom: number): number {
  const index = ZOOM_CYCLE.findIndex((preset) => Math.abs(preset - zoom) < 1e-9);
  return ZOOM_CYCLE[(index + 1) % ZOOM_CYCLE.length] ?? 1;
}
