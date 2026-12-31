import { allArtboardsBounds } from '../functions/illustrator/all-artboards-bounds';
import { gradientAnnotator } from '../functions/illustrator/gradient-annotator';
import { gridLines } from '../functions/illustrator/grid-lines';
import { hoverAnchor } from '../functions/illustrator/hover-anchor';
import { livePaintHit } from '../functions/illustrator/live-paint-hit';
import { flattenSubpath, nodeBounds, nodeSubpaths, type Vec } from '../functions/illustrator/model';
import {
  ILLUSTRATOR_GRID_MAJOR_STROKE_WIDTH,
  ILLUSTRATOR_GRID_MINOR_STROKE_WIDTH,
  ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH,
  ILLUSTRATOR_OVERLAY_STROKE_WIDTH,
  ILLUSTRATOR_SEGMENT_BOTH_ENDS_STROKE_WIDTH,
  ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH,
} from '../functions/illustrator/overlay-stroke-widths';
import {
  vectorAccessibility,
  vectorAnchorDisplay,
  vectorSelectionAnchorDisplay,
} from '../functions/illustrator/preferences';
import { resolveVectorSliceOverlay } from '../functions/illustrator/resolve-vector-slice-overlay';
import { selectionOverlay } from '../functions/illustrator/selection-overlay';
import { vectorGridInFront } from '../functions/illustrator/vector-grid-in-front';
import { vectorGridSpacing } from '../functions/illustrator/vector-grid-spacing';
import { vectorGridSubdivisions } from '../functions/illustrator/vector-grid-subdivisions';
import { vectorGuideColor } from '../functions/illustrator/vector-guide-color';
import { vectorGuideDash } from '../functions/illustrator/vector-guide-dash';
import type { IllustratorCtx } from './illustrator-toolbar';
/** Selection/gradient/drag/pen/curvature/live-paint/guides/grid overlay extras inside the canvas SVG.
 * Split from IllustratorPanel.tsx (ratchet god-file split). */
export function IllustratorOverlayExtras({ ctx }: { ctx: IllustratorCtx }) {
  const {
    doc,
    tool,
    selectedIds,
    anchorSelection,
    view,
    drawingOptions,
    simplifyGhost,
    paintOptions,
    penSession,
    curvatureSession,
    hoverPoint,
    vectorPrefs,
    dragRef,
    selected,
    livePaintGroup,
  } = ctx;
  const a11y = vectorAccessibility(vectorPrefs);
  return (
    <>
      {(tool === 'select' || tool === 'direct') &&
        (selectedIds.length > 0 || anchorSelection.length > 0) &&
        (() => {
          const overlay = selectionOverlay(doc, selectedIds, anchorSelection);
          const px = (v: Vec) => ({
            x: v.x * view.scale + view.offsetX,
            y: v.y * view.scale + view.offsetY,
          });
          const anchorPrefs = vectorAnchorDisplay(vectorPrefs);
          const hover =
            tool === 'direct' && hoverPoint && anchorPrefs.highlightOnHover
              ? hoverAnchor(doc, hoverPoint, anchorPrefs.hoverTolerancePx / view.scale)
              : null;
          const hoverPoint2 = hover
            ? overlay.anchors.find(
                (a) =>
                  a.ref.nodeId === hover.nodeId &&
                  a.ref.subpath === hover.subpath &&
                  a.ref.anchor === hover.anchor,
              )?.point
            : undefined;
          const anchorDisplay = vectorSelectionAnchorDisplay(vectorPrefs);
          const anchorStroke = anchorDisplay.anchorColor ?? 'var(--ring)';
          const singleShape = selectedIds.length === 1 && selected?.kind === 'shape';
          return (
            <g pointerEvents="none">
              {tool === 'select' && overlay.bounds && (
                <g>
                  <rect
                    x={overlay.bounds.x * view.scale + view.offsetX}
                    y={overlay.bounds.y * view.scale + view.offsetY}
                    width={overlay.bounds.width * view.scale}
                    height={overlay.bounds.height * view.scale}
                    fill="none"
                    stroke={a11y.selectionColor}
                    strokeWidth={a11y.overlayStrokeScale}
                    strokeDasharray={doc.viewPrefs.usePreviewBounds ? '5 3' : undefined}
                  />
                  {!singleShape &&
                    overlay.handles.map((h) => {
                      const c = px(h.point);
                      const size = anchorDisplay.anchorPx + 1;
                      return (
                        <rect
                          key={`bbox-${h.handle}`}
                          x={c.x - size / 2}
                          y={c.y - size / 2}
                          width={size}
                          height={size}
                          fill="var(--background)"
                          stroke={a11y.selectionColor}
                        />
                      );
                    })}
                </g>
              )}
              {tool === 'direct' && (
                <g>
                  {overlay.segments
                    .filter((segment) => segment.highlighted)
                    .map((segment, i) => {
                      const a = px(segment.a);
                      const b = px(segment.b);
                      return (
                        <line
                          key={`seg-${segment.a.x}-${segment.a.y}-${segment.b.x}-${segment.b.y}`}
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke={a11y.selectionColor}
                          strokeWidth={
                            segment.bothEnds
                              ? ILLUSTRATOR_SEGMENT_BOTH_ENDS_STROKE_WIDTH
                              : ILLUSTRATOR_OVERLAY_STROKE_WIDTH
                          }
                        />
                      );
                    })}
                  {anchorDisplay.showHandles &&
                    overlay.handleLines.map((line) => {
                      const a = px(line.anchor);
                      const b = px(line.handle);
                      const r = anchorDisplay.handleRadius;
                      return (
                        <g
                          key={`handle-${line.anchor.x}-${line.anchor.y}-${line.handle.x}-${line.handle.y}`}
                        >
                          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={anchorStroke} />
                          {anchorDisplay.handleRound ? (
                            <circle
                              cx={b.x}
                              cy={b.y}
                              r={r}
                              fill="var(--background)"
                              stroke={anchorStroke}
                            />
                          ) : (
                            <rect
                              x={b.x - r}
                              y={b.y - r}
                              width={r * 2}
                              height={r * 2}
                              fill="var(--background)"
                              stroke={anchorStroke}
                            />
                          )}
                        </g>
                      );
                    })}
                  {overlay.anchors.map((anchor) => {
                    const c = px(anchor.point);
                    const half = anchorDisplay.anchorPx / 2;
                    const fill = anchor.selected ? anchorStroke : 'var(--background)';
                    const key = `anchor-${anchor.ref.nodeId}-${anchor.ref.subpath}-${anchor.ref.anchor}`;
                    return anchorDisplay.anchorRound ? (
                      <circle
                        key={key}
                        cx={c.x}
                        cy={c.y}
                        r={half}
                        fill={fill}
                        stroke={anchorStroke}
                      />
                    ) : (
                      <rect
                        key={key}
                        x={c.x - half}
                        y={c.y - half}
                        width={anchorDisplay.anchorPx}
                        height={anchorDisplay.anchorPx}
                        fill={fill}
                        stroke={anchorStroke}
                      />
                    );
                  })}
                  {anchorDisplay.highlightOnHover &&
                    hoverPoint2 &&
                    (() => {
                      const c = px(hoverPoint2);
                      const hoverPx = anchorDisplay.anchorPx + 4;
                      return (
                        <rect
                          x={c.x - hoverPx / 2}
                          y={c.y - hoverPx / 2}
                          width={hoverPx}
                          height={hoverPx}
                          fill="none"
                          stroke="var(--warning)"
                          strokeWidth={ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH}
                        />
                      );
                    })()}
                </g>
              )}
            </g>
          );
        })()}
      {(tool === 'gradient' || tool === 'mesh') &&
        selected &&
        (() => {
          const item = selected.appearance.items.find((i) => i.paint.type === 'gradient');
          if (!item || item.paint.type !== 'gradient') return null;
          const bounds = nodeBounds(selected);
          const px = (v: Vec) => ({
            x: v.x * view.scale + view.offsetX,
            y: v.y * view.scale + view.offsetY,
          });
          if (tool === 'mesh' && item.paint.mesh) {
            const mesh = item.paint.mesh;
            const pt = (row: number, col: number) => {
              const mp = mesh.points[row * (mesh.cols + 1) + col];
              return px({
                x: bounds.x + (mp?.x ?? col / mesh.cols) * bounds.width,
                y: bounds.y + (mp?.y ?? row / mesh.rows) * bounds.height,
              });
            };
            return (
              <g pointerEvents="none" stroke="var(--ring)" fill="none">
                {Array.from({ length: mesh.rows + 1 }, (_, row) => (
                  <polyline
                    key={`mesh-row-${Array.from({ length: mesh.cols + 1 }, (_, c) => pt(row, c).x).join('-')}`}
                    points={Array.from({ length: mesh.cols + 1 }, (_, col) => {
                      const c = pt(row, col);
                      return `${c.x},${c.y}`;
                    }).join(' ')}
                  />
                ))}
                {Array.from({ length: mesh.cols + 1 }, (_, col) => (
                  <polyline
                    key={`mesh-col-${Array.from({ length: mesh.rows + 1 }, (_, r) => pt(r, col).y).join('-')}`}
                    points={Array.from({ length: mesh.rows + 1 }, (_, row) => {
                      const c = pt(row, col);
                      return `${c.x},${c.y}`;
                    }).join(' ')}
                  />
                ))}
                {mesh.points.map((mp) => {
                  const c = px({
                    x: bounds.x + mp.x * bounds.width,
                    y: bounds.y + mp.y * bounds.height,
                  });
                  return (
                    <circle
                      key={mp.id}
                      cx={c.x}
                      cy={c.y}
                      r={5}
                      fill={mp.color}
                      stroke="var(--background)"
                      strokeWidth={ILLUSTRATOR_OVERLAY_STROKE_WIDTH}
                    />
                  );
                })}
              </g>
            );
          }
          const annotator = gradientAnnotator(item.paint, bounds, doc.swatches);
          const a = px(annotator.start);
          const b = px(annotator.end);
          return (
            <g pointerEvents="none">
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="var(--ring)"
                strokeWidth={ILLUSTRATOR_OVERLAY_STROKE_WIDTH}
              />
              <circle cx={a.x} cy={a.y} r={4} fill="var(--background)" stroke="var(--ring)" />
              <circle cx={b.x} cy={b.y} r={4} fill="var(--background)" stroke="var(--ring)" />
              {annotator.stops.map((s) => {
                const c = px(s.point);
                return (
                  <circle
                    key={s.index}
                    cx={c.x}
                    cy={c.y}
                    r={6}
                    fill={s.color}
                    stroke="var(--background)"
                    strokeWidth={ILLUSTRATOR_OVERLAY_STROKE_WIDTH}
                  />
                );
              })}
              {annotator.midpoints.map((m) => {
                const c = px(m.point);
                return (
                  <rect
                    key={m.index}
                    x={c.x - 4}
                    y={c.y - 4}
                    width={8}
                    height={8}
                    transform={`rotate(45 ${c.x} ${c.y})`}
                    fill="var(--background)"
                    stroke="var(--ring)"
                  />
                );
              })}
              {annotator.focal &&
                (() => {
                  const c = px(annotator.focal);
                  return (
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={3}
                      fill="var(--warning)"
                      stroke="var(--background)"
                    />
                  );
                })()}
            </g>
          );
        })()}
      {dragRef.current?.creating &&
        (dragRef.current.creating === 'marquee' || dragRef.current.creating === 'direct-marquee') &&
        hoverPoint && (
          <rect
            x={Math.min(dragRef.current.start.x, hoverPoint.x) * view.scale + view.offsetX}
            y={Math.min(dragRef.current.start.y, hoverPoint.y) * view.scale + view.offsetY}
            width={Math.abs(hoverPoint.x - dragRef.current.start.x) * view.scale}
            height={Math.abs(hoverPoint.y - dragRef.current.start.y) * view.scale}
            fill="rgba(79,143,247,0.12)"
            stroke="var(--ring)"
            strokeDasharray="4 3"
            pointerEvents="none"
          />
        )}
      {penSession && penSession.anchors.length > 0 && (
        <g stroke="var(--ring)" fill="none">
          <polyline
            points={penSession.anchors
              .map(
                (a) =>
                  `${a.point.x * view.scale + view.offsetX},${a.point.y * view.scale + view.offsetY}`,
              )
              .join(' ')}
          />
          {drawingOptions.rubberBand && hoverPoint && (
            <line
              x1={
                (penSession.anchors[penSession.anchors.length - 1]?.point.x ?? hoverPoint.x) *
                  view.scale +
                view.offsetX
              }
              y1={
                (penSession.anchors[penSession.anchors.length - 1]?.point.y ?? hoverPoint.y) *
                  view.scale +
                view.offsetY
              }
              x2={hoverPoint.x * view.scale + view.offsetX}
              y2={hoverPoint.y * view.scale + view.offsetY}
              strokeDasharray="4 3"
            />
          )}
          {penSession.anchors.map((a, i) => (
            <g key={`${a.point.x}-${a.point.y}`}>
              {a.handle && (
                <line
                  x1={(a.point.x - a.handle.x) * view.scale + view.offsetX}
                  y1={(a.point.y - a.handle.y) * view.scale + view.offsetY}
                  x2={(a.point.x + a.handle.x) * view.scale + view.offsetX}
                  y2={(a.point.y + a.handle.y) * view.scale + view.offsetY}
                />
              )}
              <rect
                x={a.point.x * view.scale + view.offsetX - 3}
                y={a.point.y * view.scale + view.offsetY - 3}
                width={6}
                height={6}
                fill={i === 0 ? 'var(--ring)' : 'var(--background)'}
              />
            </g>
          ))}
        </g>
      )}
      {curvatureSession && curvatureSession.points.length > 0 && (
        <g stroke="var(--ring)" fill="none">
          <polyline
            points={[...curvatureSession.points, ...(hoverPoint ? [hoverPoint] : [])]
              .map(
                (pt) => `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`,
              )
              .join(' ')}
            strokeDasharray={drawingOptions.rubberBand ? undefined : '4 3'}
          />
          {curvatureSession.points.map((pt, i) => (
            <circle
              key={`${pt.x}-${pt.y}`}
              cx={pt.x * view.scale + view.offsetX}
              cy={pt.y * view.scale + view.offsetY}
              r={curvatureSession.corners.includes(i) ? 4 : 3}
              fill={curvatureSession.corners.includes(i) ? 'var(--warning)' : 'var(--background)'}
            />
          ))}
        </g>
      )}
      {(tool === 'live-paint' || tool === 'live-paint-select') &&
        hoverPoint &&
        (() => {
          const group = livePaintGroup ?? doc.nodes.find((n) => n.kind === 'group' && n.livePaint);
          if (!group || group.kind !== 'group' || !group.livePaint) return null;
          const hit = livePaintHit(doc, group.id, hoverPoint, 6 / view.scale);
          const face = group.livePaint.faces.find((f) => f.id === hit.faceId);
          const edge = group.livePaint.edges.find((e) => e.id === hit.edgeId);
          const toScreen = (pt: Vec) =>
            `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`;
          return (
            <g pointerEvents="none">
              {face?.rings.map((ring, i) => (
                <polygon
                  key={`lp-face-${ring[0]?.x ?? 0}-${ring[0]?.y ?? 0}-${ring.length}`}
                  points={ring.map(toScreen).join(' ')}
                  fill={paintOptions.fillColor}
                  fillOpacity={0.35}
                  stroke="var(--warning)"
                  strokeWidth={ILLUSTRATOR_OVERLAY_STROKE_WIDTH}
                />
              ))}
              {edge && (
                <polyline
                  points={edge.points.map(toScreen).join(' ')}
                  fill="none"
                  stroke="var(--warning)"
                  strokeWidth={Math.max(
                    ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH,
                    edge.weight * view.scale,
                  )}
                />
              )}
            </g>
          );
        })()}
      {simplifyGhost?.map((sp) => (
        <polyline
          key={`simplify-ghost-${sp.anchors[0]?.point.x ?? 0}-${sp.anchors[0]?.point.y ?? 0}-${sp.anchors.length}`}
          points={flattenSubpath(sp)
            .map((pt) => `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`)
            .join(' ')}
          fill="none"
          stroke="var(--warning)"
          strokeWidth={ILLUSTRATOR_OVERLAY_STROKE_WIDTH}
          strokeDasharray="5 4"
          pointerEvents="none"
        />
      ))}
      {doc.guides.map((guide) =>
        guide.points && guide.points.length >= 2 ? (
          <polyline
            key={guide.id}
            points={guide.points
              .map(
                (pt) => `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`,
              )
              .join(' ')}
            fill="none"
            stroke={a11y.guideColor ?? vectorGuideColor(vectorPrefs, doc.viewPrefs.guideColor)}
            strokeWidth={ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH * a11y.overlayStrokeScale}
            strokeDasharray={vectorGuideDash(vectorPrefs, doc.viewPrefs.guideStyle)}
            pointerEvents="none"
          />
        ) : guide.orientation === 'horizontal' ? (
          <line
            key={guide.id}
            x1={0}
            x2="100%"
            y1={guide.position * view.scale + view.offsetY}
            y2={guide.position * view.scale + view.offsetY}
            stroke={a11y.guideColor ?? vectorGuideColor(vectorPrefs, doc.viewPrefs.guideColor)}
            strokeWidth={ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH * a11y.overlayStrokeScale}
            strokeDasharray={vectorGuideDash(vectorPrefs, doc.viewPrefs.guideStyle)}
          />
        ) : (
          <line
            key={guide.id}
            y1={0}
            y2="100%"
            x1={guide.position * view.scale + view.offsetX}
            x2={guide.position * view.scale + view.offsetX}
            stroke={a11y.guideColor ?? vectorGuideColor(vectorPrefs, doc.viewPrefs.guideColor)}
            strokeWidth={ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH * a11y.overlayStrokeScale}
            strokeDasharray={vectorGuideDash(vectorPrefs, doc.viewPrefs.guideStyle)}
          />
        ),
      )}
      {doc.viewPrefs.grid &&
        vectorGridInFront(vectorPrefs, doc.viewPrefs.gridInFront) &&
        gridLines(
          allArtboardsBounds(doc),
          vectorGridSpacing(vectorPrefs, doc.viewPrefs.gridSpacing),
          vectorGridSubdivisions(vectorPrefs, doc.viewPrefs.gridSubdivisions),
        ).map((line) =>
          line.orientation === 'vertical' ? (
            <line
              key={`grid-v-${line.position}`}
              x1={line.position * view.scale + view.offsetX}
              x2={line.position * view.scale + view.offsetX}
              y1={0}
              y2="100%"
              stroke={doc.viewPrefs.gridColor}
              strokeOpacity={line.major ? 0.55 : 0.25}
              strokeWidth={
                line.major
                  ? ILLUSTRATOR_GRID_MAJOR_STROKE_WIDTH
                  : ILLUSTRATOR_GRID_MINOR_STROKE_WIDTH
              }
            />
          ) : (
            <line
              key={`grid-h-${line.position}`}
              x1={0}
              x2="100%"
              y1={line.position * view.scale + view.offsetY}
              y2={line.position * view.scale + view.offsetY}
              stroke={doc.viewPrefs.gridColor}
              strokeOpacity={line.major ? 0.55 : 0.25}
              strokeWidth={
                line.major
                  ? ILLUSTRATOR_GRID_MAJOR_STROKE_WIDTH
                  : ILLUSTRATOR_GRID_MINOR_STROKE_WIDTH
              }
            />
          ),
        )}
      {doc.viewPrefs.previewMode === 'outline' &&
        doc.nodes
          .filter((n) => n.visible)
          .flatMap((n) =>
            nodeSubpaths(n).map((sp) => (
              <polyline
                key={`outline-${n.id}-${sp.anchors[0]?.point.x ?? 0}-${sp.anchors[0]?.point.y ?? 0}-${sp.anchors.length}`}
                points={sp.anchors
                  .map(
                    (a) =>
                      `${a.point.x * view.scale + view.offsetX},${a.point.y * view.scale + view.offsetY}`,
                  )
                  .join(' ')}
                fill="none"
                stroke="currentColor"
                strokeWidth={ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH}
              />
            )),
          )}
      {(() => {
        const sliceOverlay = resolveVectorSliceOverlay(vectorPrefs, doc.slices);
        return sliceOverlay.items.map((slice) => {
          const x = slice.x * view.scale + view.offsetX;
          const y = slice.y * view.scale + view.offsetY;
          return (
            <g key={`slice-${slice.id}`} pointerEvents="none">
              <rect
                x={x}
                y={y}
                width={slice.width * view.scale}
                height={slice.height * view.scale}
                fill="none"
                stroke={sliceOverlay.lineColor}
                strokeWidth={ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH}
              />
              {slice.number !== null && (
                <g>
                  <rect x={x} y={y} width={16} height={14} fill={sliceOverlay.lineColor} />
                  <text
                    x={x + 8}
                    y={y + 11}
                    textAnchor="middle"
                    fontSize={10}
                    fill="var(--background)"
                  >
                    {slice.number}
                  </text>
                </g>
              )}
            </g>
          );
        });
      })()}
      {doc.viewPrefs.trimView &&
        (() => {
          const board =
            doc.artboards.find((b) => b.id === doc.activeArtboardId) ?? doc.artboards[0];
          if (!board) return null;
          const x = board.x * view.scale + view.offsetX;
          const y = board.y * view.scale + view.offsetY;
          const w = board.width * view.scale;
          const h = board.height * view.scale;
          const fill = 'var(--background)';
          return (
            <g opacity={0.92}>
              <rect x={0} y={0} width="100%" height={Math.max(0, y)} fill={fill} />
              <rect x={0} y={y + h} width="100%" height="100%" fill={fill} />
              <rect x={0} y={y} width={Math.max(0, x)} height={h} fill={fill} />
              <rect x={x + w} y={y} width="100%" height={h} fill={fill} />
            </g>
          );
        })()}
    </>
  );
}
