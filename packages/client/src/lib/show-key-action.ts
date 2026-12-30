import type { ShowNavAction } from '@dockflow/plugin-slide/functions/slide-show';

/** Slideshow keyboard map (§8). Kiosk: only Esc ends, nav still works
 * via timings/clicks; keys other than Esc are ignored by caller. */
export function showKeyAction(key: string, ctrl = false): ShowNavAction {
  const k = key.toLowerCase();
  if (ctrl) {
    if (k === 'p') return 'pen';
    if (k === 'a') return 'arrow';
    if (k === 'e') return 'eraser';
    if (k === 'h' || k === 'u') return 'hidePointer';
    return 'none';
  }
  if (['arrowright', 'arrowdown', 'pagedown', ' ', 'enter', 'n'].includes(k)) return 'next';
  if (['arrowleft', 'arrowup', 'pageup', 'p'].includes(k)) return 'previous';
  if (k === 'home') return 'first';
  if (k === 'end') return 'last';
  if (k === 'b' || k === '.') return 'black';
  if (k === 'w' || k === ',') return 'white';
  if (k === 's' || k === '+') return 'pause';
  if (k === 'escape') return 'end';
  return 'none';
}
