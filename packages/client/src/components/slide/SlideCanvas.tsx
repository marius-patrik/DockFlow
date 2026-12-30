import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import { eraseNearestDivider } from '@dockflow/plugin-slide/functions/slide-insert';
import type { Slide, SlideDeck, SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { type PointerEvent as ReactPointerEvent, type RefObject, useRef } from 'react';
import type { DrawTableState } from '@/components/slide/SlideInsertSection';
import { SlideShapeView } from '@/components/slide/SlideShapeView';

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
  /** Multi-selection (Shift-click / group / Select All, slices 8-9). */
  selectedIds?: string[];
  editingId: string | null;
  /** Find highlighting across shapes (slice 9). */
  findQuery?: string;
  spellcheck?: boolean;
  /** Draw Table overlay state (slice 10); absent when not drawing. */
  drawTable?: DrawTableState;
  onDrawTable?: (state: DrawTableState) => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  onPointerDown: (
    e: ReactPointerEvent,
    shape: SlideShape,
    mode: 'move' | 'resize' | 'rotate',
  ) => void;
  onBackgroundPointerDown: () => void;
  onDoubleClick: (shape: SlideShape) => void;
  onTextChange: (shape: SlideShape, text: string) => void;
  onShapePatch?: (shape: SlideShape, patch: Partial<SlideShape>) => void;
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
          style={{ color: deck.theme.text, fontSize: SLIDE_FONT_SIZE.footnote * fontScale }}
        >
          {deck.footerText}
        </div>
      )}
      {deck.showDate && (
        <div
          className="absolute right-[8%] bottom-[2%] text-xs"
          style={{ color: deck.theme.text, fontSize: SLIDE_FONT_SIZE.footnote * fontScale }}
        >
          {new Date().toLocaleDateString('en-GB')}
        </div>
      )}
      {deck.showSlideNumber && (
        <div
          className="absolute right-[3%] bottom-[2%] text-xs"
          style={{ color: deck.theme.text, fontSize: SLIDE_FONT_SIZE.footnote * fontScale }}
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
    selectedIds,
    editingId,
    findQuery,
    spellcheck,
    drawTable,
    onDrawTable,
    canvasRef,
    onPointerDown,
    onBackgroundPointerDown,
    onDoubleClick,
    onTextChange,
    onShapePatch,
    onEditEnd,
  } = props;
  const drawDragRef = useRef<{ x: number; y: number } | null>(null);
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
            selected={
              interactive && (shape.id === selectedId || (selectedIds?.includes(shape.id) ?? false))
            }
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
            highlightQuery={interactive ? findQuery : undefined}
            spellcheck={spellcheck}
            onTextChange={onTextChange}
            onShapePatch={onShapePatch}
            onEditEnd={onEditEnd}
          />
        );
      })}

      {interactive && drawTable?.active && onDrawTable && (
        <div
          className="absolute inset-0 z-20 cursor-crosshair"
          onPointerDown={(e) => {
            e.stopPropagation();
            const r = e.currentTarget.getBoundingClientRect();
            const fx = (e.clientX - r.left) / r.width;
            const fy = (e.clientY - r.top) / r.height;
            if (!drawTable.rect) {
              drawDragRef.current = { x: fx * deck.widthIn, y: fy * deck.heightIn };
              return;
            }
            const rect = drawTable.rect;
            const relX = (fx * deck.widthIn - rect.x) / rect.w;
            const relY = (fy * deck.heightIn - rect.y) / rect.h;
            if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return;
            // Nearer to a vertical edge fraction adds a column divider.
            const nearestCol = Math.min(
              ...[0, ...drawTable.colDividers, 1].map((d) => Math.abs(d - relX)),
            );
            const nearestRow = Math.min(
              ...[0, ...drawTable.rowDividers, 1].map((d) => Math.abs(d - relY)),
            );
            if (drawTable.eraser) {
              onDrawTable(
                nearestCol < nearestRow
                  ? { ...drawTable, colDividers: eraseNearestDivider(drawTable.colDividers, relX) }
                  : { ...drawTable, rowDividers: eraseNearestDivider(drawTable.rowDividers, relY) },
              );
            } else if (nearestCol < nearestRow) {
              onDrawTable({ ...drawTable, colDividers: [...drawTable.colDividers, relX] });
            } else {
              onDrawTable({ ...drawTable, rowDividers: [...drawTable.rowDividers, relY] });
            }
          }}
          onPointerUp={(e) => {
            if (drawTable.rect || !drawDragRef.current) return;
            const r = e.currentTarget.getBoundingClientRect();
            const endX = ((e.clientX - r.left) / r.width) * deck.widthIn;
            const endY = ((e.clientY - r.top) / r.height) * deck.heightIn;
            const start = drawDragRef.current;
            drawDragRef.current = null;
            const rect = {
              x: Math.min(start.x, endX),
              y: Math.min(start.y, endY),
              w: Math.max(0.5, Math.abs(endX - start.x)),
              h: Math.max(0.4, Math.abs(endY - start.y)),
            };
            onDrawTable({ ...drawTable, rect });
          }}
        >
          {drawTable.rect && (
            <div
              className="absolute border-2 border-[var(--ring)]"
              style={{
                left: `${(drawTable.rect.x / deck.widthIn) * 100}%`,
                top: `${(drawTable.rect.y / deck.heightIn) * 100}%`,
                width: `${(drawTable.rect.w / deck.widthIn) * 100}%`,
                height: `${(drawTable.rect.h / deck.heightIn) * 100}%`,
              }}
            >
              {drawTable.colDividers.map((d) => (
                <div
                  key={`c${d}`}
                  className="absolute top-0 h-full w-px bg-[var(--ring)]"
                  style={{ left: `${d * 100}%` }}
                />
              ))}
              {drawTable.rowDividers.map((d) => (
                <div
                  key={`r${d}`}
                  className="absolute left-0 h-px w-full bg-[var(--ring)]"
                  style={{ top: `${d * 100}%` }}
                />
              ))}
            </div>
          )}
        </div>
      )}
      <SlideFooter deck={deck} fontScale={fontScale} index={index} />
    </div>
  );
}
