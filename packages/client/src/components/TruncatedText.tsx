import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';
import { Tip } from '@/components/Tip';

/**
 * Truncation with full-text tooltip (UX checklist §5): single-line
 * ellipsis or multi-line clamp, and the custom tooltip (never native
 * `title=`) appears only when the text is actually clipped — measured
 * against the rendered box, re-measured on resize. Unclipped text
 * gets no tooltip, so short labels stay quiet.
 */
export function TruncatedText({
  text,
  lines = 1,
  className,
  side = 'bottom',
  tooltip = true,
  onClippedChange,
}: {
  text: string;
  lines?: 1 | 2 | 3;
  className?: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
  /**
   * False when an ancestor already owns the hover tooltip (tabs):
   * the ancestor reads `onClippedChange` and includes the full label
   * itself, so exactly one tooltip renders.
   */
  tooltip?: boolean;
  onClippedChange?: (clipped: boolean) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [clipped, setClipped] = useState(false);

  useEffect(() => {
    // text/lines are re-measure triggers: they change the rendered box.
    void text;
    void lines;
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      setClipped(next);
      onClippedChange?.(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, lines, onClippedChange]);

  const span = (
    <span
      ref={ref}
      data-truncated={clipped || undefined}
      className={cn(
        'min-w-0',
        lines === 1 ? 'truncate' : lines === 2 ? 'line-clamp-2' : 'line-clamp-3',
        className,
      )}
    >
      {text}
    </span>
  );
  return clipped && tooltip ? (
    <Tip content={text} side={side} repeatVisibleLabel>
      {span}
    </Tip>
  ) : (
    span
  );
}
