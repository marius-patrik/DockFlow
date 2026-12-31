import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import type { ImagePanelState } from '@dockflow/plugin-image/components/use-image-panel';
import {
  canvasAbsoluteZoom,
  canvasFitScale,
  canvasViewZoomForAbsolute,
  canvasVisibleRect,
  canvasZoomStep,
  formatCanvasZoom,
  navigatorPanForPoint,
  navigatorSliderZoom,
  navigatorThumbnailSize,
  navigatorViewZoomForBoxFraction,
  navigatorZoomSliderPosition,
  resolveNavigatorBoxColour,
} from '@dockflow/plugin-image/functions/image-canvas';
import { imageShowTooltips } from '@dockflow/plugin-image/functions/image-workspace';
import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
/**
 * Navigator (§2 canvas surfaces): server composite thumbnail with the
 * visible-region view box. Dragging the box (or clicking the
 * thumbnail) centres that document point in the canvas, dragging the
 * box corner resizes the visible region (zoom), and the slider plus
 * step buttons drive absolute zoom logarithmically. All geometry
 * comes from the image-canvas engine; the box colour follows the
 * stored guides/grid preference. Rendered only while a document is
 * open and the navigator is toggled on from the tool column.
 */
export function ImagePanelNavigator({ state }: { state: ImagePanelState }) {
  const { doc, composite, view, setView, imagePrefs, canvasRef } = state;
  const thumbRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    mode: 'move' | 'resize';
    centre: { x: number; y: number };
    boxLeftFraction: number;
  } | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => setViewport({ width: canvas.clientWidth, height: canvas.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvasRef]);

  if (!doc || viewport.width <= 0 || viewport.height <= 0) return null;

  const fitScale = canvasFitScale(doc, viewport);
  const effectiveScale = fitScale * view.zoom;
  const absoluteZoom = canvasAbsoluteZoom(view.zoom, fitScale);
  const visible = canvasVisibleRect(doc, viewport, effectiveScale, view);
  const boxColour = resolveNavigatorBoxColour(imagePrefs);
  const thumbnail = navigatorThumbnailSize(doc, { width: 176, height: 176 });
  const box = {
    left: (visible.x / doc.width) * 100,
    top: (visible.y / doc.height) * 100,
    width: (visible.width / doc.width) * 100,
    height: (visible.height / doc.height) * 100,
  };

  const pointerFraction = (e: React.PointerEvent) => {
    const rect = thumbRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0.5, y: 0.5 };
    return {
      x: (e.clientX - rect.left) / Math.max(1, rect.width),
      y: (e.clientY - rect.top) / Math.max(1, rect.height),
    };
  };
  const centreOn = (fraction: { x: number; y: number }) =>
    setView((v) => ({
      ...v,
      ...navigatorPanForPoint(doc, fitScale * v.zoom, {
        x: fraction.x * doc.width,
        y: fraction.y * doc.height,
      }),
    }));
  const setAbsoluteZoom = (absolute: number) =>
    setView((v) => ({ ...v, zoom: canvasViewZoomForAbsolute(absolute, fitScale) }));

  return (
    <section
      className="absolute bottom-2 end-2 w-48 rounded border bg-background/95 p-2 shadow"
      aria-label="Navigator"
    >
      <div
        ref={thumbRef}
        className="relative mx-auto touch-none overflow-hidden rounded-sm bg-muted"
        style={{ width: thumbnail.width, height: thumbnail.height }}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          dragRef.current = {
            mode: 'move',
            centre: { x: visible.x + visible.width / 2, y: visible.y + visible.height / 2 },
            boxLeftFraction: visible.x / doc.width,
          };
          centreOn(pointerFraction(e));
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current;
          if (!drag) return;
          const fraction = pointerFraction(e);
          if (drag.mode === 'move') {
            centreOn(fraction);
          } else {
            const zoom = navigatorViewZoomForBoxFraction(
              doc,
              viewport,
              fraction.x - drag.boxLeftFraction,
            );
            setView({
              zoom,
              ...navigatorPanForPoint(doc, fitScale * zoom, drag.centre),
            });
          }
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
      >
        {composite.data?.dataBase64 ? (
          <img
            src={`data:image/png;base64,${composite.data.dataBase64}`}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full object-fill"
          />
        ) : null}
        <div
          className="absolute cursor-move border-2"
          style={{
            left: `${box.left}%`,
            top: `${box.top}%`,
            width: `${box.width}%`,
            height: `${box.height}%`,
            borderColor: boxColour,
          }}
        >
          <div
            className="absolute -bottom-1 -end-1 size-3 cursor-nwse-resize rounded-sm border bg-background"
            style={{ borderColor: boxColour }}
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              dragRef.current = {
                mode: 'resize',
                centre: {
                  x: visible.x + visible.width / 2,
                  y: visible.y + visible.height / 2,
                },
                boxLeftFraction: visible.x / doc.width,
              };
            }}
          />
        </div>
      </div>
      <div className="mt-1 flex items-center gap-1">
        <Tip content={imageShowTooltips(imagePrefs) ? 'Zoom out' : null}>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Zoom out"
            onClick={() => setAbsoluteZoom(canvasZoomStep(absoluteZoom, -1))}
          >
            <Minus className="size-4" />
          </Button>
        </Tip>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(navigatorZoomSliderPosition(absoluteZoom) * 1000)}
          aria-label="Navigator zoom"
          className="min-w-0 flex-1"
          onChange={(e) => setAbsoluteZoom(navigatorSliderZoom(+e.target.value / 1000))}
        />
        <Tip content={imageShowTooltips(imagePrefs) ? 'Zoom in' : null}>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Zoom in"
            onClick={() => setAbsoluteZoom(canvasZoomStep(absoluteZoom, 1))}
          >
            <Plus className="size-4" />
          </Button>
        </Tip>
        <span className="w-12 text-end text-xs tabular-nums">{formatCanvasZoom(absoluteZoom)}</span>
      </div>
    </section>
  );
}
