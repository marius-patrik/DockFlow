import { nextRenderCount, RENDER_CHUNK } from '@dockflow/lib/perf/next-render-count';
import { type ReactNode, useEffect, useRef, useState } from 'react';

/**
 * Chunked mounting for long lists (UX checklist §10): rows mount one
 * chunk at a time as the sentinel approaches the viewport, append-only
 * so the scroll anchor never moves and already-mounted rows keep
 * their state. Used by the Explorer tree (root and each folder), where
 * a directory can hold thousands of entries; row elements beyond the
 * mounted chunk are created but never mounted, so their queries and
 * effects do not run.
 */
export function ChunkedRows({ rows }: { rows: ReactNode[] }) {
  const [count, setCount] = useState(RENDER_CHUNK);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const total = rows.length;
  const mounted = Math.min(count, total);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || mounted >= total) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setCount((current) => nextRenderCount(current, total));
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [mounted, total]);

  return (
    <>
      {rows.slice(0, mounted)}
      {mounted < total ? (
        <div ref={sentinelRef} aria-hidden data-chunked-rows-sentinel className="h-px" />
      ) : null}
    </>
  );
}
