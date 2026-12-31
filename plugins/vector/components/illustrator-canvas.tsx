import { Button } from '@dockflow/lib/components/ui/button';
import { useEffect, useRef } from 'react';
import { allArtboardsBounds } from '../functions/illustrator/all-artboards-bounds';
import { artboardGuides } from '../functions/illustrator/artboard-guides';
import { filterVectorSmartGuides } from '../functions/illustrator/filter-vector-smart-guides';
import { freeTransformHandles } from '../functions/illustrator/free-transform-handles';
import { gridLines } from '../functions/illustrator/grid-lines';
import { guideFromRuler } from '../functions/illustrator/guide-from-ruler';
import { nodeBounds } from '../functions/illustrator/model';
import {
  ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH,
  ILLUSTRATOR_GRID_MAJOR_STROKE_WIDTH,
  ILLUSTRATOR_GRID_MINOR_STROKE_WIDTH,
  ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH,
  ILLUSTRATOR_OVERLAY_STROKE_WIDTH,
  ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH,
} from '../functions/illustrator/overlay-stroke-widths';
import { paintBaseColor } from '../functions/illustrator/paint-base-color';
import { perspectiveGridLines } from '../functions/illustrator/perspective-grid-lines';
import {
  isGreekedAtScale,
  vectorPerformance,
  vectorRulerUnit,
  vectorSelectionAnnouncement,
  vectorZoomFrame,
} from '../functions/illustrator/preferences';
import { proxyPaint } from '../functions/illustrator/proxy-paint';
import { rulerOrigin } from '../functions/illustrator/ruler-origin';
import { rulerTicks } from '../functions/illustrator/ruler-ticks';
import { shapeWidgets } from '../functions/illustrator/shape-widgets';
import { smartGuidesComplete } from '../functions/illustrator/smart-guides-complete';
import { strokePreview } from '../functions/illustrator/stroke-preview';
import { truncateCanvasLabel } from '../functions/illustrator/truncate-canvas-label';
import { vectorBrightnessFilter } from '../functions/illustrator/vector-brightness-filter';
import { vectorCanvasColor } from '../functions/illustrator/vector-canvas-color';
import { vectorCanvasCursor } from '../functions/illustrator/vector-canvas-cursor';
import { vectorGridInFront } from '../functions/illustrator/vector-grid-in-front';
import { vectorGridSpacing } from '../functions/illustrator/vector-grid-spacing';
import { vectorGridSubdivisions } from '../functions/illustrator/vector-grid-subdivisions';
import { vectorSmartGuideColor } from '../functions/illustrator/vector-smart-guide-color';
import { vectorSmartGuidesEnabled } from '../functions/illustrator/vector-smart-guides-enabled';
import { zoomAtPoint } from '../functions/illustrator/zoom-at-point';
import { IllustratorOverlayExtras } from './illustrator-overlay';
import type { IllustratorCtx } from './illustrator-toolbar';
/** Canvas column: isolation banner, canvas, placed images, grid/artboard/perspective/smart-guide overlay and rulers.
 * Split from IllustratorPanel.tsx (ratchet god-file split). */
export function IllustratorCanvas({ ctx }: { ctx: IllustratorCtx }) {
  const {
    doc,
    tool,
    view,
    setView,
    isolation,
    drawingOptions,
    hoverPoint,
    strokePreviewState,
    canvasRef,
    vectorPrefs,
    commit,
    selected,
    selectedIds,
    currentAppearance,
    selectionBounds,
    exitIsolation,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  } = ctx;
  const performancePrefs = vectorPerformance(vectorPrefs);
  // Animated-zoom preference: wheel zoom eases to its target over
  // 140 ms; further wheel ticks retarget from the pending target so
  // fast scrolling still accumulates exactly. Off = instant zoom.
  const zoomAnimRef = useRef<{ target: typeof view; raf: number } | null>(null);
  useEffect(
    () => () => {
      if (zoomAnimRef.current) cancelAnimationFrame(zoomAnimRef.current.raf);
    },
    [],
  );
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {isolation && (
        <div className="flex items-center justify-between border-b bg-accent px-3 py-1 text-xs">
          <span>
            Isolation mode — <strong>{isolation.label}</strong> (double-click outside or Esc to
            exit)
          </span>
          <Button size="sm" variant="outline" onClick={exitIsolation}>
            Done
          </Button>
        </div>
      )}
      <div
        className="relative flex min-h-0 min-w-0 flex-1"
        style={{
          background: vectorCanvasColor(vectorPrefs),
          filter: vectorBrightnessFilter(vectorPrefs),
          ...(doc.viewPrefs.viewRotation !== 0
            ? { transform: `rotate(${doc.viewPrefs.viewRotation}deg)` }
            : {}),
        }}
      >
        <div role="status" aria-live="polite" className="sr-only">
          {vectorSelectionAnnouncement(
            vectorPrefs,
            doc.nodes.filter((n) => selectedIds.includes(n.id)).map((n) => n.name),
          )}
        </div>
        <canvas
          // GPU-preview toggle remounts the canvas: its context type
          // (webgpu vs 2d) is fixed once created.
          key={performancePrefs.gpuPreview ? 'gpu-preview' : 'cpu-preview'}
          ref={canvasRef}
          style={{
            cursor: vectorCanvasCursor(
              vectorPrefs,
              drawingOptions.preciseCursor &&
                (tool === 'pen' || tool === 'curvature' || tool === 'pencil')
                ? 'crosshair'
                : undefined,
            ),
            imageRendering:
              doc.viewPrefs.pixelPreview || !vectorPrefs.general.antiAliasedArtwork
                ? 'pixelated'
                : undefined,
            opacity: doc.viewPrefs.previewMode === 'outline' ? 0.15 : undefined,
          }}
          className="min-h-0 min-w-0 flex-1 touch-none"
          aria-label="Artwork canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onWheel={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
            const factor = doc.viewPrefs.scrubbyZoom
              ? Math.exp(-event.deltaY / 240)
              : event.deltaY < 0
                ? 1.1
                : 0.9;
            if (!performancePrefs.animatedZoom) {
              if (zoomAnimRef.current) cancelAnimationFrame(zoomAnimRef.current.raf);
              zoomAnimRef.current = null;
              setView((v) => zoomAtPoint(v, anchor, factor));
              return;
            }
            const from = view;
            const target = zoomAtPoint(zoomAnimRef.current?.target ?? view, anchor, factor);
            if (zoomAnimRef.current) cancelAnimationFrame(zoomAnimRef.current.raf);
            const start = performance.now();
            const step = (now: number) => {
              const progress = Math.min(1, (now - start) / 140);
              setView(vectorZoomFrame(from, target, progress));
              if (progress < 1) {
                zoomAnimRef.current = { target, raf: requestAnimationFrame(step) };
              } else {
                zoomAnimRef.current = null;
              }
            };
            zoomAnimRef.current = { target, raf: requestAnimationFrame(step) };
          }}
        />
        {/* Placed-image pixels + perspective grid + guides overlay:
              pointer-events none so canvas tools keep every gesture. */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {doc.nodes
            .filter((n) => n.kind === 'image' && n.visible && n.src)
            .map((n) =>
              n.kind === 'image' ? (
                <img
                  key={n.id}
                  src={n.src}
                  alt=""
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: n.x * view.scale + view.offsetX,
                    top: n.y * view.scale + view.offsetY,
                    width: n.width * view.scale,
                    height: n.height * view.scale,
                    opacity: n.appearance.opacity,
                    clipPath: n.crop
                      ? `inset(${n.crop.top * 100}% ${n.crop.right * 100}% ${n.crop.bottom * 100}% ${n.crop.left * 100}%)`
                      : undefined,
                  }}
                />
              ) : null,
            )}
          {
            <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
              {doc.viewPrefs.grid &&
                !vectorGridInFront(vectorPrefs, doc.viewPrefs.gridInFront) &&
                gridLines(
                  allArtboardsBounds(doc),
                  vectorGridSpacing(vectorPrefs, doc.viewPrefs.gridSpacing),
                  vectorGridSubdivisions(vectorPrefs, doc.viewPrefs.gridSubdivisions),
                ).map((line) =>
                  line.orientation === 'vertical' ? (
                    <line
                      key={`gridb-v-${line.position}`}
                      x1={line.position * view.scale + view.offsetX}
                      x2={line.position * view.scale + view.offsetX}
                      y1={0}
                      y2="100%"
                      stroke={doc.viewPrefs.gridColor}
                      strokeOpacity={line.major ? 0.4 : 0.18}
                      strokeWidth={
                        line.major
                          ? ILLUSTRATOR_GRID_MAJOR_STROKE_WIDTH
                          : ILLUSTRATOR_GRID_MINOR_STROKE_WIDTH
                      }
                    />
                  ) : (
                    <line
                      key={`gridb-h-${line.position}`}
                      x1={0}
                      x2="100%"
                      y1={line.position * view.scale + view.offsetY}
                      y2={line.position * view.scale + view.offsetY}
                      stroke={doc.viewPrefs.gridColor}
                      strokeOpacity={line.major ? 0.4 : 0.18}
                      strokeWidth={
                        line.major
                          ? ILLUSTRATOR_GRID_MAJOR_STROKE_WIDTH
                          : ILLUSTRATOR_GRID_MINOR_STROKE_WIDTH
                      }
                    />
                  ),
                )}
              {doc.artboards.map((board, index) => {
                const guides = artboardGuides(doc, board);
                const x = board.x * view.scale + view.offsetX;
                const y = board.y * view.scale + view.offsetY;
                const w = board.width * view.scale;
                const h = board.height * view.scale;
                const active = board.id === doc.activeArtboardId;
                return (
                  <g key={board.id}>
                    {board.fadeOutside && active && (
                      <rect x={0} y={0} width="100%" height="100%" fill="rgba(0,0,0,0.35)" />
                    )}
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      fill="none"
                      stroke={active ? '#4f8ff7' : '#868e96'}
                      strokeWidth={
                        active
                          ? ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH
                          : ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH
                      }
                    />
                    <rect
                      x={guides.bleed.x * view.scale + view.offsetX}
                      y={guides.bleed.y * view.scale + view.offsetY}
                      width={guides.bleed.width * view.scale}
                      height={guides.bleed.height * view.scale}
                      fill="none"
                      stroke="#e03131"
                      strokeDasharray="4 3"
                      strokeWidth={ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH}
                    />
                    {board.videoSafeAreas && (
                      <>
                        <rect
                          x={guides.actionSafe.x * view.scale + view.offsetX}
                          y={guides.actionSafe.y * view.scale + view.offsetY}
                          width={guides.actionSafe.width * view.scale}
                          height={guides.actionSafe.height * view.scale}
                          fill="none"
                          stroke="#2f9e44"
                          strokeWidth={ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH}
                        />
                        <rect
                          x={guides.titleSafe.x * view.scale + view.offsetX}
                          y={guides.titleSafe.y * view.scale + view.offsetY}
                          width={guides.titleSafe.width * view.scale}
                          height={guides.titleSafe.height * view.scale}
                          fill="none"
                          stroke="#f08c00"
                          strokeWidth={ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH}
                        />
                      </>
                    )}
                    {board.showCenterMark && (
                      <>
                        <line
                          x1={x + w / 2 - 8}
                          x2={x + w / 2 + 8}
                          y1={y + h / 2}
                          y2={y + h / 2}
                          stroke="#868e96"
                        />
                        <line
                          x1={x + w / 2}
                          x2={x + w / 2}
                          y1={y + h / 2 - 8}
                          y2={y + h / 2 + 8}
                          stroke="#868e96"
                        />
                      </>
                    )}
                    {board.showCrossHairs && (
                      <>
                        <line
                          x1={x + w / 2}
                          x2={x + w / 2}
                          y1={y}
                          y2={y + h}
                          stroke="#adb5bd"
                          strokeDasharray="3 3"
                        />
                        <line
                          x1={x}
                          x2={x + w}
                          y1={y + h / 2}
                          y2={y + h / 2}
                          stroke="#adb5bd"
                          strokeDasharray="3 3"
                        />
                      </>
                    )}
                    {doc.viewPrefs.showArtboardNames && (
                      <text
                        x={x}
                        y={Math.max(12, y - 4)}
                        fontSize={11}
                        fill={active ? '#4f8ff7' : '#868e96'}
                      >
                        {truncateCanvasLabel(`${index + 1} · ${board.name}`, w, 11)}
                      </text>
                    )}
                  </g>
                );
              })}
              {doc.perspective.visible &&
                perspectiveGridLines(
                  doc.perspective,
                  doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 },
                ).map((line) => (
                  <line
                    key={`${line.plane}-${line.from.x},${line.from.y}-${line.to.x},${line.to.y}`}
                    x1={line.from.x * view.scale + view.offsetX}
                    y1={line.from.y * view.scale + view.offsetY}
                    x2={line.to.x * view.scale + view.offsetX}
                    y2={line.to.y * view.scale + view.offsetY}
                    stroke={doc.perspective.color}
                    strokeOpacity={
                      line.plane === doc.perspective.activePlane
                        ? doc.perspective.opacity
                        : doc.perspective.opacity * 0.45
                    }
                    strokeWidth={
                      line.plane === 'horizon'
                        ? ILLUSTRATOR_OVERLAY_STROKE_WIDTH
                        : ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH
                    }
                  />
                ))}
              {vectorSmartGuidesEnabled(vectorPrefs, drawingOptions.smartGuides) &&
                hoverPoint &&
                (tool === 'pen' ||
                  tool === 'curvature' ||
                  tool === 'pencil' ||
                  tool === 'rect' ||
                  tool === 'ellipse' ||
                  tool === 'line' ||
                  tool === 'free-transform') &&
                filterVectorSmartGuides(
                  vectorPrefs,
                  tool,
                  smartGuidesComplete(doc, hoverPoint, 6 / view.scale),
                  hoverPoint,
                ).map(({ guide, label }) => {
                  const labelAt = guide.point ?? {
                    x: guide.orientation === 'vertical' ? guide.position : hoverPoint.x,
                    y: guide.orientation === 'horizontal' ? guide.position : hoverPoint.y,
                  };
                  return (
                    <g
                      key={`sg-${guide.kind}-${guide.orientation}-${guide.position}-${guide.label}`}
                      pointerEvents="none"
                    >
                      {guide.from && guide.to ? (
                        <>
                          <line
                            x1={guide.from.x * view.scale + view.offsetX}
                            y1={guide.from.y * view.scale + view.offsetY}
                            x2={guide.to.x * view.scale + view.offsetX}
                            y2={guide.to.y * view.scale + view.offsetY}
                            stroke={vectorSmartGuideColor(vectorPrefs)}
                            strokeDasharray="4 3"
                          />
                          {guide.point && (
                            <circle
                              cx={guide.point.x * view.scale + view.offsetX}
                              cy={guide.point.y * view.scale + view.offsetY}
                              r={guide.kind === 'intersection' ? 4 : 3}
                              fill="none"
                              stroke={vectorSmartGuideColor(vectorPrefs)}
                            />
                          )}
                        </>
                      ) : guide.orientation === 'horizontal' ? (
                        <line
                          x1={0}
                          x2="100%"
                          y1={guide.position * view.scale + view.offsetY}
                          y2={guide.position * view.scale + view.offsetY}
                          stroke={vectorSmartGuideColor(vectorPrefs)}
                          strokeDasharray="4 3"
                        />
                      ) : (
                        <line
                          y1={0}
                          y2="100%"
                          x1={guide.position * view.scale + view.offsetX}
                          x2={guide.position * view.scale + view.offsetX}
                          stroke={vectorSmartGuideColor(vectorPrefs)}
                          strokeDasharray="4 3"
                        />
                      )}
                      {label && (
                        <text
                          x={labelAt.x * view.scale + view.offsetX + 6}
                          y={Math.max(12, labelAt.y * view.scale + view.offsetY - 6)}
                          fontSize={11}
                          fill={vectorSmartGuideColor(vectorPrefs)}
                        >
                          {truncateCanvasLabel(label, 160, 11)}
                        </text>
                      )}
                    </g>
                  );
                })}
              {strokePreviewState &&
                strokePreview(
                  strokePreviewState.kind,
                  strokePreviewState.points,
                  {
                    ...drawingOptions,
                    baseWidth:
                      selected?.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.weight ??
                      2,
                  },
                  strokePreviewState.samples,
                ).outlines.map((outline, i) => (
                  <polygon
                    key={`stroke-preview-${outline.anchors[0]?.point.x ?? 0}-${outline.anchors[0]?.point.y ?? 0}-${outline.anchors.length}`}
                    points={outline.anchors
                      .map(
                        (a) =>
                          `${a.point.x * view.scale + view.offsetX},${a.point.y * view.scale + view.offsetY}`,
                      )
                      .join(' ')}
                    fill={
                      strokePreviewState.kind === 'eraser'
                        ? 'rgba(224,49,49,0.25)'
                        : (paintBaseColor(
                            proxyPaint(currentAppearance(true), 'fill'),
                            doc.swatches,
                          ) ?? '#1c1c1e')
                    }
                    stroke={strokePreviewState.kind === 'eraser' ? '#e03131' : 'none'}
                    strokeDasharray={strokePreviewState.kind === 'eraser' ? '4 3' : undefined}
                  />
                ))}
              {tool === 'free-transform' &&
                selectionBounds() &&
                (() => {
                  const bounds = selectionBounds() as NonNullable<
                    ReturnType<typeof selectionBounds>
                  >;
                  return (
                    <g stroke="#4f8ff7" fill="white">
                      <rect
                        x={bounds.x * view.scale + view.offsetX}
                        y={bounds.y * view.scale + view.offsetY}
                        width={bounds.width * view.scale}
                        height={bounds.height * view.scale}
                        fill="none"
                      />
                      {freeTransformHandles(bounds).map((h) => (
                        <rect
                          key={h.handle}
                          x={h.point.x * view.scale + view.offsetX - 4}
                          y={h.point.y * view.scale + view.offsetY - 4}
                          width={8}
                          height={8}
                        />
                      ))}
                    </g>
                  );
                })()}
              {(tool === 'select' || tool === 'direct') && selected?.kind === 'shape' && (
                <g pointerEvents="none">
                  {(() => {
                    const bounds = nodeBounds(
                      selected,
                      doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric',
                    );
                    return (
                      <rect
                        x={bounds.x * view.scale + view.offsetX}
                        y={bounds.y * view.scale + view.offsetY}
                        width={bounds.width * view.scale}
                        height={bounds.height * view.scale}
                        fill="none"
                        stroke="#4f8ff7"
                        strokeDasharray={doc.viewPrefs.usePreviewBounds ? '5 3' : undefined}
                      />
                    );
                  })()}
                  {shapeWidgets(selected).map((widget) => {
                    const cx = widget.point.x * view.scale + view.offsetX;
                    const cy = widget.point.y * view.scale + view.offsetY;
                    return widget.kind === 'transform' ? (
                      <rect
                        key={widget.id}
                        x={cx - 4}
                        y={cy - 4}
                        width={8}
                        height={8}
                        fill="white"
                        stroke="#4f8ff7"
                      />
                    ) : (
                      <circle
                        key={widget.id}
                        cx={cx}
                        cy={cy}
                        r={5}
                        fill="#e8590c"
                        stroke="white"
                        strokeWidth={ILLUSTRATOR_OVERLAY_STROKE_WIDTH}
                      />
                    );
                  })}
                </g>
              )}
              {doc.nodes
                .filter(
                  (n) =>
                    n.kind === 'text' &&
                    n.visible &&
                    isGreekedAtScale(vectorPrefs, n.fontSize, view.scale),
                )
                .map((n) => {
                  const bounds = nodeBounds(n);
                  return (
                    <rect
                      key={`greeked-${n.id}`}
                      x={bounds.x * view.scale + view.offsetX}
                      y={bounds.y * view.scale + view.offsetY}
                      width={Math.max(2, bounds.width * view.scale)}
                      height={Math.max(2, bounds.height * view.scale)}
                      fill="#868e96"
                      opacity={0.85}
                    />
                  );
                })}
              <IllustratorOverlayExtras ctx={ctx} />
            </svg>
          }
          {doc.viewPrefs.rulers && (
            <>
              <svg
                className="pointer-events-auto absolute top-0 right-0 left-5 h-5 cursor-row-resize bg-muted/60"
                aria-label="Horizontal ruler — drag down to add a guide"
                onPointerDown={(event) => {
                  if (doc.viewPrefs.guidesLocked) return;
                  const container = event.currentTarget.parentElement?.getBoundingClientRect();
                  const onUp = (up: PointerEvent) => {
                    window.removeEventListener('pointerup', onUp);
                    if (!container) return;
                    const guide = guideFromRuler('horizontal', up.clientY - container.top, view);
                    commit({ ...doc, guides: [...doc.guides, guide] }, 'Add guide from ruler');
                  };
                  window.addEventListener('pointerup', onUp);
                }}
              >
                {rulerTicks(
                  allArtboardsBounds(doc).x - 200,
                  allArtboardsBounds(doc).x + allArtboardsBounds(doc).width + 200,
                  vectorRulerUnit(vectorPrefs, doc.viewPrefs.rulerUnit),
                  rulerOrigin(doc).x,
                  view.scale,
                ).map((tick) => (
                  <g key={`rx-${tick.position}`}>
                    <line
                      x1={tick.position * view.scale + view.offsetX - 20}
                      x2={tick.position * view.scale + view.offsetX - 20}
                      y1={tick.major ? 8 : 14}
                      y2={20}
                      stroke="currentColor"
                      strokeOpacity={0.5}
                    />
                    {tick.major && (
                      <text
                        x={tick.position * view.scale + view.offsetX - 18}
                        y={8}
                        fontSize={8}
                        fill="currentColor"
                        opacity={0.7}
                      >
                        {tick.label}
                      </text>
                    )}
                  </g>
                ))}
              </svg>
              <svg
                className="pointer-events-auto absolute top-5 bottom-0 left-0 w-5 cursor-col-resize bg-muted/60"
                aria-label="Vertical ruler — drag right to add a guide"
                onPointerDown={(event) => {
                  if (doc.viewPrefs.guidesLocked) return;
                  const container = event.currentTarget.parentElement?.getBoundingClientRect();
                  const onUp = (up: PointerEvent) => {
                    window.removeEventListener('pointerup', onUp);
                    if (!container) return;
                    const guide = guideFromRuler('vertical', up.clientX - container.left, view);
                    commit({ ...doc, guides: [...doc.guides, guide] }, 'Add guide from ruler');
                  };
                  window.addEventListener('pointerup', onUp);
                }}
              >
                {rulerTicks(
                  allArtboardsBounds(doc).y - 200,
                  allArtboardsBounds(doc).y + allArtboardsBounds(doc).height + 200,
                  vectorRulerUnit(vectorPrefs, doc.viewPrefs.rulerUnit),
                  rulerOrigin(doc).y,
                  view.scale,
                ).map((tick) => (
                  <g key={`ry-${tick.position}`}>
                    <line
                      y1={tick.position * view.scale + view.offsetY - 20}
                      y2={tick.position * view.scale + view.offsetY - 20}
                      x1={tick.major ? 8 : 14}
                      x2={20}
                      stroke="currentColor"
                      strokeOpacity={0.5}
                    />
                    {tick.major && (
                      <text
                        y={10}
                        x={-(tick.position * view.scale + view.offsetY - 20)}
                        fontSize={8}
                        fill="currentColor"
                        opacity={0.7}
                        textAnchor="middle"
                        transform="rotate(-90)"
                      >
                        {tick.label}
                      </text>
                    )}
                  </g>
                ))}
              </svg>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
