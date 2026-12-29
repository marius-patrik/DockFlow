import type { MotionRect } from './origin-transform-origin';

/**
 * DOM pieces for a panel's origin animation: the mounted panel surface
 * (`data-panel-id` wrapper from the registry renderer) and the rect of
 * the control it returns to on close — its tab first, then its
 * pinned/dock button. Either may be absent (panel never mounted,
 * tab bar hidden); callers treat that as instant, never an error.
 */
export function findPanelMotionTarget(panelId: string): {
  element: HTMLElement | null;
  returnRect: MotionRect | null;
} {
  const element =
    [...document.querySelectorAll<HTMLElement>('[data-panel-id]')].find(
      (entry) => entry.dataset.panelId === panelId,
    ) ?? null;
  const controls = [...document.querySelectorAll<HTMLElement>('[data-ctx-panel-id]')].filter(
    (entry) => entry.dataset.ctxPanelId === panelId,
  );
  const control = controls.find((entry) => entry.dataset.ctxType === 'tab') ?? controls[0] ?? null;
  const rect = control?.getBoundingClientRect();
  return {
    element,
    returnRect:
      rect && rect.width > 0 && rect.height > 0
        ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        : null,
  };
}
