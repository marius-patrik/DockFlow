import { type PointerEvent as ReactPointerEvent, type RefObject, useRef, useState } from 'react';
import { isInk } from '../../functions/is-ink';
import { lassoSelectIds } from '../../functions/lasso-select-ids';
import { makeInkShape } from '../../functions/make-ink-shape';
import { pointErase } from '../../functions/point-erase';
import { replayPointsAt } from '../../functions/replay-points-at';
import { rulerSnap } from '../../functions/ruler-snap';
import { SLIDE_FONT_SIZE } from '../../functions/slide-font';
import type { InkPoint } from '../../functions/slide-ink';
import { eraseNearestDivider } from '../../functions/slide-insert';
import type { Slide, SlideDeck, SlideShape } from '../../functions/slide-model';
import { strokeEraseIds } from '../../functions/stroke-erase-ids';
import type { DrawState } from './SlideDrawSection';
import type { DrawTableState } from './SlideInsertSection';
import { SlideShapeView } from './SlideShapeView';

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
  /** Draw ink state (slice 11, §4); absent when not drawing. */
  draw?: DrawState;
  onDraw?: (state: DrawState) => void;
  onAddShape?: (shape: SlideShape) => void;
  onMutateShapes?: (fn: (shapes: SlideShape[]) => SlideShape[]) => void;
  onSelectShapes?: (ids: string[]) => void;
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

/** Draw ink capture overlay (slice 11, §4): pen/highlighter/pencil and
 * freeform strokes, stroke/point erasers, lasso select and the ruler,
 * wired to the slide-ink engine. Rendered only while a draw tool is
 * armed; pointer capture keeps the stroke on the canvas. */
function DrawInkOverlay(props: {
  deck: SlideDeck;
  target: Slide;
  draw: DrawState;
  onDraw?: ((state: DrawState) => void) | undefined;
  onAddShape?: ((shape: SlideShape) => void) | undefined;
  onMutateShapes?: ((fn: (shapes: SlideShape[]) => SlideShape[]) => void) | undefined;
  onSelectShapes?: ((ids: string[]) => void) | undefined;
}) {
  const { deck, target, draw, onDraw, onAddShape, onMutateShapes, onSelectShapes } = props;
  const [liveStroke, setLiveStroke] = useState<InkPoint[]>([]);
  const liveStrokeRef = useRef<InkPoint[]>([]);
  const strokeStartRef = useRef(0);
  const setStroke = (points: InkPoint[]) => {
    liveStrokeRef.current = points;
    setLiveStroke(points);
  };
  return (
    <div
      className="absolute inset-0 z-20 cursor-crosshair touch-none"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (draw.stylusOnly && e.pointerType !== 'pen') return;
        e.currentTarget.setPointerCapture(e.pointerId);
        strokeStartRef.current = performance.now();
        const r = e.currentTarget.getBoundingClientRect();
        const point: InkPoint = {
          x: ((e.clientX - r.left) / r.width) * deck.widthIn,
          y: ((e.clientY - r.top) / r.height) * deck.heightIn,
          pressure: e.pressure || 0.5,
          tiltX: e.tiltX ?? 0,
          tiltY: e.tiltY ?? 0,
          t: 0,
        };
        if (draw.tool === 'stroke-eraser') {
          const ids = strokeEraseIds(target.shapes, point.x, point.y);
          if (ids.length) onMutateShapes?.((shapes) => shapes.filter((sh) => !ids.includes(sh.id)));
        } else if (draw.tool === 'point-eraser') {
          onMutateShapes?.((shapes) =>
            shapes.flatMap((sh) => (isInk(sh) ? pointErase(sh, point.x, point.y) : [sh])),
          );
        }
        setStroke([point]);
      }}
      onPointerMove={(e) => {
        if (!liveStrokeRef.current.length) return;
        const r = e.currentTarget.getBoundingClientRect();
        const point: InkPoint = {
          x: ((e.clientX - r.left) / r.width) * deck.widthIn,
          y: ((e.clientY - r.top) / r.height) * deck.heightIn,
          pressure: e.pressure || 0.5,
          tiltX: e.tiltX ?? 0,
          tiltY: e.tiltY ?? 0,
          t: performance.now() - strokeStartRef.current,
        };
        if (draw.tool === 'stroke-eraser') {
          const ids = strokeEraseIds(target.shapes, point.x, point.y);
          if (ids.length) onMutateShapes?.((shapes) => shapes.filter((sh) => !ids.includes(sh.id)));
        } else if (draw.tool === 'point-eraser') {
          onMutateShapes?.((shapes) =>
            shapes.flatMap((sh) => (isInk(sh) ? pointErase(sh, point.x, point.y) : [sh])),
          );
        }
        setStroke([...liveStrokeRef.current, point]);
      }}
      onPointerCancel={() => setStroke([])}
      onPointerUp={() => {
        const points = liveStrokeRef.current;
        setStroke([]);
        const first = points[0];
        const last = points[points.length - 1];
        if (points.length < 2 || !draw.tool || !first || !last) return;
        if (draw.tool === 'lasso') {
          onSelectShapes?.(lassoSelectIds(target.shapes, points));
        } else if (draw.tool === 'ruler') {
          const snapped = rulerSnap(first, last);
          onAddShape?.(makeInkShape([first, snapped.end], draw.pen));
          onDraw?.({
            ...draw,
            rulerReadout: `Ruler: ${snapped.angleDeg}°, ${snapped.lengthIn} in`,
          });
        } else if (
          draw.tool === 'pen' ||
          draw.tool === 'highlighter' ||
          draw.tool === 'pencil' ||
          draw.tool === 'freeform'
        ) {
          onAddShape?.(
            makeInkShape(
              points,
              { ...draw.pen, tool: draw.tool === 'freeform' ? 'pen' : draw.tool },
              draw.tool === 'freeform',
            ),
          );
        }
      }}
    >
      {liveStroke.length > 1 && (
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox={`0 0 ${deck.widthIn} ${deck.heightIn}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            points={liveStroke.map((pt) => `${pt.x},${pt.y}`).join(' ')}
            fill="none"
            stroke={draw.tool === 'lasso' ? 'var(--ring)' : draw.pen.color}
            strokeWidth={(draw.tool === 'lasso' ? 1.5 : draw.pen.widthPt) / 72}
            strokeDasharray={draw.tool === 'lasso' ? '0.08 0.05' : undefined}
            strokeLinecap="round"
            opacity={draw.pen.opacity}
          />
        </svg>
      )}
    </div>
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
    draw,
    onDraw,
    onAddShape,
    onMutateShapes,
    onSelectShapes,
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
        backgroundColor: target.background,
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
      {target.shapes.map((rawShape) => {
        const shape =
          interactive && draw?.replayAtMs != null && isInk(rawShape)
            ? { ...rawShape, inkPoints: replayPointsAt(rawShape, draw.replayAtMs) }
            : rawShape;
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

      {interactive && draw?.tool && (
        <DrawInkOverlay
          deck={deck}
          target={target}
          draw={draw}
          onDraw={onDraw}
          onAddShape={onAddShape}
          onMutateShapes={onMutateShapes}
          onSelectShapes={onSelectShapes}
        />
      )}
      <SlideFooter deck={deck} fontScale={fontScale} index={index} />
    </div>
  );
}
