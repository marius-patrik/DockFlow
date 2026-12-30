import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area';
import { resolveScrollShadow, type ScrollShadow } from '@dockflow/lib/scroll/resolve-scroll-shadow';
import { cn } from 'cn';
import * as React from 'react';

/**
 * Shared scroll container. Edge shadows indicate more content
 * beyond the edge (UX checklist §6, TODO row 41): each fade shows
 * exactly while content lies past that edge, measured on scroll,
 * mount and viewport/content resize.
 */
function ScrollArea({ className, children, ...props }: ScrollAreaPrimitive.Root.Props) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const [shadow, setShadow] = React.useState<ScrollShadow>({ top: false, bottom: false });

  const measure = React.useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const next = resolveScrollShadow(el);
    setShadow((prev) => (prev.top === next.top && prev.bottom === next.bottom ? prev : next));
  }, []);

  React.useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure, children]);

  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn('relative', className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        data-slot="scroll-area-viewport"
        onScroll={measure}
        className="size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 focus-visible:outline-(length:--ring-width)"
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <div
        aria-hidden
        data-slot="scroll-area-shadow-top"
        className={cn('scroll-shadow scroll-shadow-top', shadow.top && 'scroll-shadow-visible')}
      />
      <div
        aria-hidden
        data-slot="scroll-area-shadow-bottom"
        className={cn(
          'scroll-shadow scroll-shadow-bottom',
          shadow.bottom && 'scroll-shadow-visible',
        )}
      />
      <ScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function ScrollBar({
  className,
  orientation = 'vertical',
  ...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        'flex touch-none p-px transition-colors select-none data-horizontal:h-2.5 data-horizontal:flex-col data-horizontal:border-t data-horizontal:border-t-transparent data-vertical:h-full data-vertical:w-2.5 data-vertical:border-s data-vertical:border-s-transparent',
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className="relative flex-1 rounded-full bg-border"
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

export { ScrollArea, ScrollBar };
