import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ContextMenuRequest } from '@/components/GlobalContextMenu';
import type { ClipboardContextProvider } from '@/lib/clipboard';
import type { ContextTarget } from '@/lib/context-target';
import { detectMenuContext } from '@/lib/detect-menu-context';
import {
  createLongPressRecognizer,
  LONG_PRESS_MS,
} from '@/lib/long-press/create-long-press-recognizer';

// The menu itself (actions, clipboard, customization config) lazy-loads
// on first right-click and idle-prefetches, keeping it out of the shell
// chunk (perf budget). This host owns the global listeners and captures
// the first click so nothing is lost while the chunk loads.
const GlobalContextMenu = lazy(() =>
  import('@/components/GlobalContextMenu').then((m) => ({ default: m.GlobalContextMenu })),
);

export function GlobalContextMenuHost({ onOpenPalette }: { onOpenPalette: () => void }) {
  const [request, setRequest] = useState<ContextMenuRequest | null>(null);
  const [mounted, setMounted] = useState(false);
  const nonce = useRef(0);

  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const context = detectMenuContext(target);
      if (context === null) return; // specific menu handles it
      event.preventDefault();
      nonce.current += 1;
      setMounted(true);
      setRequest({
        nonce: nonce.current,
        x: event.clientX,
        y: event.clientY,
        context,
        target,
      });
    };
    // Browser panel iframes live in another document; they forward
    // right-clicks here with a provider for the page inside.
    const onForwarded = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          x: number;
          y: number;
          provider: ClipboardContextProvider;
          targetInfo?: ContextTarget;
        }>
      ).detail;
      if (!detail) return;
      nonce.current += 1;
      setMounted(true);
      setRequest({
        nonce: nonce.current,
        x: detail.x,
        y: detail.y,
        context: 'generic',
        target: null,
        provider: detail.provider,
        targetInfo: detail.targetInfo,
      });
    };
    // Touch long-press = context menu (UX §11): held still past the
    // threshold opens the same menu at the touch point; movement or
    // lift cancels, so scrolling never triggers it.
    const recognizer = createLongPressRecognizer();
    let pressTimer: number | undefined;
    let pressTarget: HTMLElement | null = null;
    const cancelPress = () => {
      if (pressTimer !== undefined) window.clearTimeout(pressTimer);
      pressTimer = undefined;
      pressTarget = null;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      recognizer.down({
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: event.timeStamp,
      });
      cancelPress();
      pressTarget = event.target as HTMLElement | null;
      pressTimer = window.setTimeout(() => {
        const press = recognizer.poll(performance.now());
        if (press && pressTarget) {
          pressTarget.dispatchEvent(
            new MouseEvent('contextmenu', {
              bubbles: true,
              cancelable: true,
              clientX: press.x,
              clientY: press.y,
            }),
          );
        }
        cancelPress();
      }, LONG_PRESS_MS);
    };
    const onPointerMove = (event: PointerEvent) => {
      recognizer.move({
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: event.timeStamp,
      });
    };
    const onPointerUp = (event: PointerEvent) => {
      recognizer.up(event.pointerId);
      cancelPress();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('dockflow:context-menu', onForwarded);
    const idle =
      typeof requestIdleCallback === 'function'
        ? requestIdleCallback(() => void import('@/components/GlobalContextMenu'))
        : undefined;
    return () => {
      cancelPress();
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('dockflow:context-menu', onForwarded);
      if (idle !== undefined) cancelIdleCallback(idle);
    };
  }, []);

  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <GlobalContextMenu onOpenPalette={onOpenPalette} request={request} />
    </Suspense>
  );
}
