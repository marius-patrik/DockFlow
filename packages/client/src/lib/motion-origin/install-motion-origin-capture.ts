import { rememberMotionOrigin } from './remember-motion-origin';

/**
 * Capture the activating control for spatial-continuity motion
 * (UX §9): a pointer press or Enter/Space on a pinned/dock/tab
 * element (`data-ctx-panel-id`) remembers that panel's origin; any
 * other button remembers a generic origin for the dialog it opens.
 * Capture phase, so the rect is read before the click reflows the
 * shell. Returns the uninstaller.
 */
export function installMotionOriginCapture(): () => void {
  const remember = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    const panelControl = target.closest<HTMLElement>('[data-ctx-panel-id]');
    const control = panelControl ?? target.closest<HTMLElement>('button, [role="button"], summary');
    if (!control) return;
    const rect = control.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    rememberMotionOrigin(panelControl?.dataset.ctxPanelId ?? null, {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
  };
  const onPointerDown = (event: PointerEvent) => remember(event.target);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') remember(event.target);
  };
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
  };
}
