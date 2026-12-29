import { EyeOff, Star } from 'lucide-react';
import type { MutableRefObject } from 'react';
import { Button } from '@/components/ui/button';
import type { Slide, SlideDeck } from '@/lib/slide-model';

export interface SlideThumbnailProps {
  deck: SlideDeck;
  slide: Slide;
  index: number;
  active: boolean;
  /** In the Ctrl/Shift thumbnail multi-selection (slice 5). */
  multiSelected?: boolean;
  dragSlideRef: MutableRefObject<number | null>;
  /** Click with modifier keys for range/toggle multi-select. */
  onSelect: (index: number, event: React.MouseEvent) => void;
  onContextMenu?: (index: number) => void;
  onDragStartSlide?: (index: number) => void;
  /** Drop of a (possibly multi-slide) block onto this thumbnail. */
  onDropSlide: (to: number) => void;
}

export function SlideThumbnail(props: SlideThumbnailProps) {
  const {
    deck,
    slide: s,
    index: i,
    active,
    multiSelected,
    dragSlideRef,
    onSelect,
    onContextMenu,
    onDragStartSlide,
    onDropSlide,
  } = props;
  return (
    <Button
      variant="secondary"
      size="none"
      aria-label={`Slide ${i + 1}`}
      key={s.id}
      type="button"
      draggable
      aria-label={`Slide ${i + 1}`}
      aria-pressed={multiSelected ?? false}
      className={`rounded-md border p-1 text-left ${active || multiSelected ? 'border-[var(--ring)]' : ''} ${multiSelected ? 'bg-accent/60' : ''} ${s.hidden ? 'opacity-50' : ''}`}
      onClick={(e) => onSelect(i, e)}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu?.(i);
      }}
      onDragStart={() => {
        dragSlideRef.current = i;
        onDragStartSlide?.(i);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => onDropSlide(i)}
    >
      <div
        className="relative w-full overflow-hidden"
        style={{ aspectRatio: `${deck.widthIn}/${deck.heightIn}`, background: s.background }}
      >
        {s.shapes.slice(0, 8).map((sh) => (
          <div
            key={sh.id}
            className="absolute overflow-hidden text-(length:calc(var(--text-micro)*2/3))"
            style={{
              left: `${(sh.x / deck.widthIn) * 100}%`,
              top: `${(sh.y / deck.heightIn) * 100}%`,
              width: `${(sh.w / deck.widthIn) * 100}%`,
              height: `${(sh.h / deck.heightIn) * 100}%`,
              background:
                sh.kind === 'text' || sh.kind === 'table' || sh.kind === 'chart'
                  ? 'transparent'
                  : sh.fill,
              color: sh.color,
            }}
          >
            {sh.text}
          </div>
        ))}
      </div>
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {i + 1}
        {s.transition.kind !== 'none' && <Star className="h-3 w-3" aria-label="Has transition" />}
        {s.hidden && <EyeOff className="h-3 w-3" aria-label="Hidden slide" />}
      </span>
    </Button>
  );
}
