import { rafCoalesce } from './raf-coalesce';

/**
 * The one pointer-drag session for shell chrome (window/tab/splitter
 * neighbours, sidebar rails, floating omnibar): pointer capture on
 * the handle, moves coalesced to one rAF application per frame
 * writing straight to the DOM (transform / CSS var), and exactly
 * one commit on release. Dragging never round-trips React state,
 * settings apply, or persistence per move — that was the lag.
 * `html[data-dragging]` lets CSS drop transitions, backdrop blur
 * and iframe hit-testing for the duration (index.css).
 */
export interface PointerDragHandlers {
  /** Per frame, latest position. DOM writes only. */
  onMove: (clientX: number, clientY: number) => void;
  /** Once, on release, with the exact final position. Persist here. */
  onEnd?: (clientX: number, clientY: number) => void;
  onCancel?: () => void;
}

export function beginPointerDrag(
  handle: HTMLElement,
  pointerId: number,
  handlers: PointerDragHandlers,
): void {
  try {
    handle.setPointerCapture(pointerId);
  } catch {
    // Capture is an optimisation; window listeners still track.
  }
  document.documentElement.dataset.dragging = 'true';
  const moves = rafCoalesce<{ x: number; y: number }>(({ x, y }) => handlers.onMove(x, y));
  let last = { x: 0, y: 0 };
  const cleanup = () => {
    moves.cancel();
    delete document.documentElement.dataset.dragging;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    last = { x: event.clientX, y: event.clientY };
    moves.schedule(last);
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    last = { x: event.clientX, y: event.clientY };
    moves.schedule(last);
    moves.flush();
    cleanup();
    handlers.onEnd?.(last.x, last.y);
  };
  const onPointerCancel = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    cleanup();
    handlers.onCancel?.();
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
}
