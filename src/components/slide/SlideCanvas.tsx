import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { SlideShapeView } from '@/components/slide/SlideShapeView';
import type { Slide, SlideDeck, SlideShape } from '@/lib/slide-model';

const TRANSITION_CSS: Record<string, string> = {
  fade: 'slide-fade',
  push: 'slide-push',
  wipe: 'slide-wipe',
  zoom: 'slide-zoom',
  dissolve: 'slide-fade',
  split: 'slide-split',
};

export interface SlideCanvasProps {
  deck: SlideDeck;
  target: Slide;
  index: number;
  interactive: boolean;
  presenting: boolean;
  presentStep: number;
  showGrid: boolean;
  scale: number;
  fontScale: number;
  selectedId: string | null;
  editingId: string | null;
  canvasRef: RefObject<HTMLDivElement | null>;
  onPointerDown: (e: ReactPointerEvent, shape: SlideShape, mode: 'move' | 'resize') => void;
  onBackgroundPointerDown: () => void;
  onDoubleClick: (shape: SlideShape) => void;
  onTextChange: (shape: SlideShape, text: string) => void;
  onEditEnd: () => void;
}

function SlideFooter({
  deck,
  fontScale,
  index,
}: {
  deck: SlideDeck;
  fontScale: number;
  index: number;
}) {
  return (
    <>
      {deck.showFooter && deck.footerText && (
        <div
          className="absolute bottom-[2%] left-[4%] text-xs"
          style={{ color: deck.theme.text, fontSize: 12 * fontScale }}
        >
          {deck.footerText}
        </div>
      )}
      {deck.showDate && (
        <div
          className="absolute right-[8%] bottom-[2%] text-xs"
          style={{ color: deck.theme.text, fontSize: 12 * fontScale }}
        >
          {new Date().toLocaleDateString('en-GB')}
        </div>
      )}
      {deck.showSlideNumber && (
        <div
          className="absolute right-[3%] bottom-[2%] text-xs"
          style={{ color: deck.theme.text, fontSize: 12 * fontScale }}
        >
          {index + 1}
        </div>
      )}
    </>
  );
}

export function SlideCanvas(props: SlideCanvasProps) {
  const {
    deck,
    target,
    index,
    interactive,
    presenting,
    presentStep,
    showGrid,
    scale,
    fontScale,
    selectedId,
    editingId,
    canvasRef,
    onPointerDown,
    onBackgroundPointerDown,
    onDoubleClick,
    onTextChange,
    onEditEnd,
  } = props;
  let clickSeen = 0;
  return (
    <div
      ref={interactive ? canvasRef : undefined}
      className="relative w-full shadow-lg"
      style={{
        aspectRatio: `${deck.widthIn} / ${deck.heightIn}`,
        background: target.background,
        backgroundImage:
          interactive && showGrid
            ? 'linear-gradient(to right, rgba(128,128,128,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,128,128,0.18) 1px, transparent 1px)'
            : undefined,
        backgroundSize: interactive && showGrid ? `${scale / 2}px ${scale / 2}px` : undefined,
        animation:
          presenting && target.transition.kind !== 'none'
            ? `${TRANSITION_CSS[target.transition.kind]} ${target.transition.durationMs}ms ease both`
            : undefined,
      }}
      onPointerDown={interactive ? onBackgroundPointerDown : undefined}
    >
      <style>{`@keyframes slide-fade{from{opacity:0}to{opacity:1}}@keyframes slide-push{from{transform:translateX(6%);opacity:.4}to{transform:none;opacity:1}}@keyframes slide-wipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}@keyframes slide-zoom{from{transform:scale(.92);opacity:0}to{transform:scale(1);opacity:1}}@keyframes slide-split{from{clip-path:inset(50% 0 50% 0)}to{clip-path:inset(0 0 0 0)}}`}</style>
      {target.shapes.map((shape) => {
        const animated = shape.animation.effect !== 'none';
        if (animated && shape.animation.start === 'on-click') clickSeen += 1;
        const revealed =
          !presenting ||
          !animated ||
          shape.animation.start !== 'on-click' ||
          clickSeen <= presentStep;
        return (
          <SlideShapeView
            key={shape.id}
            shape={shape}
            deckWidthIn={deck.widthIn}
            deckHeightIn={deck.heightIn}
            fontScale={fontScale}
            accent={deck.theme.accent}
            selected={interactive && shape.id === selectedId}
            editing={interactive && editingId === shape.id}
            interactive={interactive}
            style={{
              opacity: revealed ? undefined : 0,
              transition: presenting
                ? `opacity ${shape.animation.durationMs}ms ease ${shape.animation.delayMs}ms, transform ${shape.animation.durationMs}ms ease ${shape.animation.delayMs}ms`
                : undefined,
            }}
            onPointerDown={onPointerDown}
            onDoubleClick={onDoubleClick}
            onTextChange={onTextChange}
            onEditEnd={onEditEnd}
          />
        );
      })}
      <SlideFooter deck={deck} fontScale={fontScale} index={index} />
    </div>
  );
}
