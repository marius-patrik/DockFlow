import { originTransformOrigin } from './origin-transform-origin';
import { takeMotionOrigin } from './take-motion-origin';

/**
 * Point a dialog's zoom pivot at the button that opened it (UX §9
 * spatial continuity): the index.css enter animation grows from that
 * control and the exit animation reverses into it, since the origin
 * stays stamped for the dialog's whole life. No fresh activation
 * (keyboard shortcut, programmatic open) leaves the centred default.
 */
export function applyDialogOrigin(element: HTMLElement | null): void {
  if (!element) return;
  const origin = takeMotionOrigin(null);
  if (!origin) return;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  element.style.transformOrigin = originTransformOrigin(origin, {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  });
  element.dataset.motionOrigin = '';
}
