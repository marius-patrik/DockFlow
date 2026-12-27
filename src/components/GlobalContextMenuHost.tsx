import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ContextMenuRequest } from '@/components/GlobalContextMenu';
import type { ClipboardContextProvider } from '@/lib/clipboard';
import { type ContextTarget, detectMenuContext } from '@/lib/context-target';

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
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('dockflow:context-menu', onForwarded);
    const idle =
      typeof requestIdleCallback === 'function'
        ? requestIdleCallback(() => void import('@/components/GlobalContextMenu'))
        : undefined;
    return () => {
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
