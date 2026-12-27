import { EyeOff, Star } from 'lucide-react';
import type { MutableRefObject } from 'react';
import type { Slide, SlideDeck } from '@/lib/slide-model';

export interface SlideThumbnailProps {
  deck: SlideDeck;
  slide: Slide;
  index: number;
  active: boolean;
  dragSlideRef: MutableRefObject<number | null>;
  onSelect: (index: number) => void;
  onReorder: (from: number, to: number) => void;
}

export function SlideThumbnail(props: SlideThumbnailProps) {
  const { deck, slide: s, index: i, active, dragSlideRef, onSelect, onReorder } = props;
  return (
    <button
      key={s.id}
      type="button"
      draggable
      className={`rounded-md border p-1 text-left ${active ? 'border-[var(--ring)]' : ''} ${s.hidden ? 'opacity-50' : ''}`}
      onClick={() => onSelect(i)}
      onDragStart={() => {
        dragSlideRef.current = i;
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => {
        const from = dragSlideRef.current;
        dragSlideRef.current = null;
        if (from !== null && from !== i) onReorder(from, i);
      }}
    >
      <div
        className="relative w-full overflow-hidden"
        style={{ aspectRatio: `${deck.widthIn}/${deck.heightIn}`, background: s.background }}
      >
        {s.shapes.slice(0, 8).map((sh) => (
          <div
            key={sh.id}
            className="absolute overflow-hidden text-[6px]"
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
    </button>
  );
}
