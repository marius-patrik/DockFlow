import { pixelSnapVars } from './pixel-snap-vars';

/**
 * Publish the pixel-snap variables on <html> and keep them current
 * when the window moves to a display with a different scaling factor
 * (or the user zooms): a resolution media query fires exactly when
 * devicePixelRatio changes, so hairlines re-snap without polling
 * (UX §6 pixel-snapping, TODO row 41). Returns a cleanup function.
 */
export function installPixelSnapVars(
  root: HTMLElement = document.documentElement,
  win: Window = window,
): () => void {
  const apply = () => {
    for (const [name, value] of Object.entries(pixelSnapVars(win.devicePixelRatio))) {
      root.style.setProperty(name, value);
    }
  };
  apply();
  let query: MediaQueryList | null = null;
  const listen = () => {
    query?.removeEventListener('change', onChange);
    query = win.matchMedia(`(resolution: ${win.devicePixelRatio}dppx)`);
    query.addEventListener('change', onChange);
  };
  const onChange = () => {
    apply();
    listen();
  };
  listen();
  return () => query?.removeEventListener('change', onChange);
}
