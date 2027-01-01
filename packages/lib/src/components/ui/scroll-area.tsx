import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area';
import { cn } from 'cn';
import * as React from 'react';
import { resolveScrollShadow, type ScrollShadow } from '../../scroll/resolve-scroll-shadow';

/**
 * Shared scroll container (#1867): the root carries the shrink
 * contract (`min-w-0`/`min-h-0`) so it can shrink as a flex/grid
 * child instead of forcing its min-content on neighbours, and the
 * scrollbar is the one canonical scrollbar system — sized and
 * coloured by the same `--scrollbar-*` tokens as native overflow
 * containers (scrollbars.css / index.css), never a second
 * hardcoded geometry. Edge shadows indicate more content
 * beyond the edge (UX checklist §6, TODO row 41): each fade shows
 * exactly while content lies past that edge, measured on scroll,
 * mount and viewport/content resize. The custom thumb is the one
 * scrollbar (Base UI hides the native one on the viewport) and it
 * carries the same adjustable --scrollbar-* tokens as native
 * overflow and Monaco, so every surface scrolls with one style.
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
      className={cn('relative min-w-0 min-h-0', className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        data-slot="scroll-area-viewport"
        onScroll={measure}
        className="size-full min-w-0 min-h-0 rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 focus-visible:outline-(length:--ring-width)"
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
        'flex touch-none bg-(--scrollbar-track) transition-colors select-none data-horizontal:h-(--scrollbar-width) data-horizontal:flex-col data-horizontal:border-t data-horizontal:border-t-transparent data-vertical:h-full data-vertical:w-(--scrollbar-width) data-vertical:border-s data-vertical:border-s-transparent',
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className="relative flex-1 rounded-(--scrollbar-thumb-radius) bg-(--scrollbar-thumb) transition-colors hover:bg-(--scrollbar-thumb-hover) active:bg-(--scrollbar-thumb-active)"
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

export { ScrollArea, ScrollBar };
