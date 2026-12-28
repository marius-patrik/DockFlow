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
}: {
  text: string;
  lines?: 1 | 2 | 3;
  className?: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [clipped, setClipped] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when text/lines change the rendered box
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      setClipped(el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, lines]);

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
  return clipped ? (
    <Tip content={text} side={side}>
      {span}
    </Tip>
  ) : (
    span
  );
}
