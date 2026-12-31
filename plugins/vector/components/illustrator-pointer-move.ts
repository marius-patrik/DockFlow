import { applyGradientDrag } from '../functions/illustrator/apply-gradient-drag';
import { applyShapeWidgetDrag } from '../functions/illustrator/apply-shape-widget-drag';
import { applyTransformSpec } from '../functions/illustrator/apply-transform-spec';
import { applyWarpBrushToSelection } from '../functions/illustrator/apply-warp-brush-to-selection';
import { boundingBoxTransform } from '../functions/illustrator/bounding-box-transform';
import { boundsMovingPoints } from '../functions/illustrator/bounds-moving-points';
import { dragShapeBounds } from '../functions/illustrator/drag-shape-bounds';
import { constrainDrawingPoint } from '../functions/illustrator/drawing';
import { freeTransformNodes } from '../functions/illustrator/free-transform-nodes';
import { meshPointOp } from '../functions/illustrator/mesh-point-op';
import { nodeBounds, translateNode } from '../functions/illustrator/model';
import { moveAnchors } from '../functions/illustrator/move-anchors';
import { moveArtboard } from '../functions/illustrator/move-artboard';
import { moveDirectionHandle } from '../functions/illustrator/move-direction-handle';
import { moveSegment } from '../functions/illustrator/move-segment';
import { selectionBoundsOf } from '../functions/illustrator/selection-bounds-of';
import { flattenNodes } from '../functions/illustrator/selection-flatten-nodes';
import { setGradientOnNode } from '../functions/illustrator/set-gradient-on-node';
import { snapArtboard } from '../functions/illustrator/snap-artboard';
import { snappedMoveDelta } from '../functions/illustrator/snapped-move-delta';
import { starCreationRatio } from '../functions/illustrator/star-creation-ratio';
import { vectorConstrainAngle } from '../functions/illustrator/vector-constrain-angle';
import type { useIllustratorPointerDown } from './illustrator-pointer-down';

/** Canvas pointer-move drag handling.
 * Split from IllustratorPanel.tsx (ratchet god-file split); behaviour
 * is unchanged, stages chain via ReturnType. */
export function useIllustratorPointerMove(prev: ReturnType<typeof useIllustratorPointerDown>) {
  const {
    setDoc,
    tool,
    selectedIds,
    view,
    setStatus,
    warpTool,
    warpBrush,
    drawingOptions,
    setHoverPoint,
    setStrokePreviewState,
    docRef,
    vectorPrefs,
    dragRef,
    selection,
    toCanvas,
    snappedPoint,
    widthToolDrag,
  } = prev;
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const rawPoint = toCanvas(event);
    if (
      tool === 'pen' ||
      tool === 'curvature' ||
      tool === 'pencil' ||
      tool === 'blob' ||
      tool === 'eraser' ||
      tool === 'knife' ||
      tool === 'live-paint' ||
      tool === 'live-paint-select' ||
      tool === 'shape-builder' ||
      tool === 'paintbrush' ||
      tool === 'rect' ||
      tool === 'ellipse' ||
      tool === 'line' ||
      tool === 'free-transform' ||
      tool === 'select' ||
      tool === 'gradient' ||
      tool === 'mesh' ||
      tool === 'direct'
    )
      setHoverPoint(rawPoint);
    if (!drag) return;
    const point =
      drag.creating === 'pen-anchor' && event.shiftKey
        ? constrainDrawingPoint(
            drag.start,
            rawPoint,
            true,
            vectorConstrainAngle(vectorPrefs, drawingOptions.constrainAngle),
          )
        : rawPoint;
    if (drag.creating && drag.space && drag.lastPoint) {
      drag.start = {
        x: drag.start.x + point.x - drag.lastPoint.x,
        y: drag.start.y + point.y - drag.lastPoint.y,
      };
    }
    drag.lastPoint = point;
    if (drag.creating === 'gradient' && drag.startDoc && drag.nodeId) {
      const node = drag.startDoc.nodes.find((n) => n.id === drag.nodeId);
      const item = node?.appearance.items.find((i) => i.paint.type === 'gradient');
      if (node && item?.paint.type === 'gradient') {
        setDoc(
          setGradientOnNode(
            drag.startDoc,
            node.id,
            item.id,
            applyGradientDrag(item.paint, drag.start, point, nodeBounds(node)),
          ),
        );
      }
      return;
    }
    if (drag.creating?.startsWith('mesh-point:') && drag.startDoc && drag.nodeId) {
      const node = drag.startDoc.nodes.find((n) => n.id === drag.nodeId);
      const item = node?.appearance.items.find(
        (i) => i.paint.type === 'gradient' && i.paint.gradientType === 'mesh',
      );
      if (node && item?.paint.type === 'gradient') {
        const bounds = nodeBounds(node);
        setDoc(
          setGradientOnNode(
            drag.startDoc,
            node.id,
            item.id,
            meshPointOp(item.paint, {
              kind: 'update',
              pointId: drag.creating.slice('mesh-point:'.length),
              patch: {
                x: bounds.width ? (point.x - bounds.x) / bounds.width : 0.5,
                y: bounds.height ? (point.y - bounds.y) / bounds.height : 0.5,
              },
            }),
          ),
        );
      }
      return;
    }
    if (drag.shapeWidget) {
      const { nodeId, widget, startNode } = drag.shapeWidget;
      const next = applyShapeWidgetDrag(startNode, widget, point, drag.start, {
        alt: event.altKey,
        shift: event.shiftKey,
      });
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? next : n)),
      }));
      return;
    }
    if (tool === 'star' && drag.creating === 'star' && drag.shapeSpec) {
      if (event.ctrlKey || event.metaKey) {
        if (!drag.shapeSpec.frozenBounds) {
          drag.shapeSpec = {
            ...drag.shapeSpec,
            frozenBounds: dragShapeBounds(drag.start, point, {
              fromCentre: event.altKey,
              constrain: event.shiftKey,
            }),
          };
        }
        const frozen = drag.shapeSpec.frozenBounds ?? dragShapeBounds(drag.start, point, {});
        drag.shapeSpec = {
          ...drag.shapeSpec,
          starInnerRatio: starCreationRatio(drag.shapeSpec.sides ?? 5, {
            ctrl: true,
            centre: { x: frozen.x + frozen.width / 2, y: frozen.y + frozen.height / 2 },
            outerRadius: Math.min(frozen.width, frozen.height) / 2,
            point,
          }),
        };
        setStatus('Star: Ctrl-drag inner radius (outer radius frozen)');
      } else if (drag.shapeSpec.frozenBounds) {
        drag.shapeSpec = { ...drag.shapeSpec, frozenBounds: undefined };
      }
    }
    if (tool === 'free-transform' && drag.freeTransform && drag.startDoc) {
      const result = freeTransformNodes(
        drag.startDoc,
        drag.freeTransform.ids,
        drag.freeTransform.handle,
        snappedPoint(point),
        { shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey || event.metaKey },
      );
      setDoc(result.document);
      return;
    }
    if (tool === 'artboard' && drag.creating?.startsWith('artboard-move:') && drag.startDoc) {
      const boardId = drag.creating.slice('artboard-move:'.length);
      const board = drag.startDoc.artboards.find((b) => b.id === boardId);
      if (board) {
        const snapped = snapArtboard(
          { ...board, x: board.x + point.x - drag.start.x, y: board.y + point.y - drag.start.y },
          drag.startDoc.artboards.filter((b) => b.id !== boardId),
          {
            guides: drag.startDoc.guides,
            grid: drag.startDoc.viewPrefs.snapToGrid
              ? drag.startDoc.viewPrefs.gridSpacing
              : undefined,
          },
        );
        setDoc(
          moveArtboard(
            drag.startDoc,
            boardId,
            snapped.x - board.x,
            snapped.y - board.y,
            !event.shiftKey,
          ),
        );
        setStatus(
          `${board.name}: ${Math.round(snapped.width)}×${Math.round(snapped.height)} at ${Math.round(snapped.x)}, ${Math.round(snapped.y)}${event.shiftKey ? ' (artboard only)' : ''}`,
        );
      }
      return;
    }
    if (
      (tool === 'pencil' ||
        tool === 'shaper' ||
        tool === 'paintbrush' ||
        tool === 'lasso' ||
        tool === 'smooth' ||
        tool === 'path-eraser' ||
        tool === 'join' ||
        tool === 'blob' ||
        tool === 'eraser' ||
        tool === 'knife' ||
        tool === 'shape-builder') &&
      drag.pen
    ) {
      drag.pen.push(point);
      drag.pressures?.push(event.pressure || 0.5);
      if (tool === 'pencil' || tool === 'paintbrush' || tool === 'blob' || tool === 'eraser')
        setStrokePreviewState({
          kind: tool,
          points: [...drag.pen],
          samples: [
            ...(drag.samples ?? []),
            {
              pressure: event.pressure || 0.5,
              tiltX: event.tiltX,
              tiltY: event.tiltY,
              rotation: event.twist,
            },
          ],
        });
      drag.samples?.push({
        pressure: event.pressure || 0.5,
        tiltX: event.tiltX,
        tiltY: event.tiltY,
        rotation: event.twist,
      });
      return;
    }
    if ((tool === 'warp' || tool === 'reshape') && drag.startDoc) {
      const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
      const ids = selection.length
        ? selection.map((n) => n.id)
        : docRef.current.nodes.map((n) => n.id);
      setDoc(
        applyWarpBrushToSelection(
          drag.startDoc,
          ids,
          point,
          warpBrush.radius / view.scale,
          tool === 'reshape' ? 'reshape' : warpTool,
          warpBrush.strength,
          delta,
        ),
      );
      return;
    }
    if (tool === 'puppet' && drag.nodeId && drag.puppetPin !== undefined) {
      const nodeId = drag.nodeId;
      const pinIndex = drag.puppetPin;
      setDoc((prev) => {
        const node = prev.nodes.find((n) => n.id === nodeId);
        if (!node) return prev;
        const bounds = nodeBounds(node);
        const to = {
          x: bounds.width ? (point.x - bounds.x) / bounds.width : 0.5,
          y: bounds.height ? (point.y - bounds.y) / bounds.height : 0.5,
        };
        return {
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  appearance: {
                    ...n.appearance,
                    effects: (n.appearance.effects ?? []).map((e) =>
                      e.kind === 'puppet-warp'
                        ? {
                            ...e,
                            pins: e.pins.map((pin, i) => (i === pinIndex ? { ...pin, to } : pin)),
                          }
                        : e,
                    ),
                  },
                }
              : n,
          ),
        };
      });
      return;
    }
    if (tool === 'width' && drag.widthPoint) {
      widthToolDrag(point, event.altKey);
      return;
    }
    if (drag.direct && drag.startDoc) {
      const startDoc = drag.startDoc;
      const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
      if (drag.direct.kind === 'handle-in' || drag.direct.kind === 'handle-out') {
        setDoc(
          moveDirectionHandle(
            startDoc,
            drag.direct.ref,
            drag.direct.kind === 'handle-in' ? 'in' : 'out',
            snappedPoint(point),
            { breakHandles: event.altKey },
          ),
        );
      } else {
        const refs = drag.direct.refs;
        const anchorPoints = refs.flatMap((ref) => {
          const node = flattenNodes(startDoc).find((f) => f.node.id === ref.nodeId)?.node;
          const anchor =
            node?.kind === 'path' ? node.subpaths[ref.subpath]?.anchors[ref.anchor] : undefined;
          return anchor ? [anchor.point] : [];
        });
        const snapped = snappedMoveDelta(startDoc, anchorPoints, delta, 6 / view.scale, [
          ...new Set(refs.map((r) => r.nodeId)),
        ]);
        if (snapped.snap) setStatus(`Snapped to ${snapped.snap.kind}`);
        setDoc(
          drag.direct.kind === 'segment'
            ? moveSegment(startDoc, drag.direct.ref, snapped.delta.x, snapped.delta.y)
            : moveAnchors(startDoc, refs, snapped.delta.x, snapped.delta.y),
        );
      }
      return;
    }
    if (drag.boundsDrag && drag.startDoc) {
      const spec = boundingBoxTransform(drag.boundsDrag.bounds, drag.boundsDrag.handle, point, {
        alt: event.altKey,
        shift: event.shiftKey,
        ctrl: event.ctrlKey || event.metaKey,
        startPoint: drag.start,
      });
      if (drag.boundsDrag.handle === 'rotate' && event.shiftKey)
        spec.rotation = Math.round(spec.rotation / 15) * 15;
      setDoc(applyTransformSpec(drag.startDoc, drag.boundsDrag.ids, spec).document);
      return;
    }
    if (drag.objectIds && drag.startDoc) {
      const startDoc = drag.startDoc;
      const ids = drag.objectIds;
      const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
      const bounds = selectionBoundsOf(startDoc, ids);
      const snapped = bounds
        ? snappedMoveDelta(startDoc, boundsMovingPoints(bounds), delta, 6 / view.scale, ids)
        : { delta, snap: null };
      if (snapped.snap) setStatus(`Snapped to ${snapped.snap.kind}`);
      setDoc({
        ...startDoc,
        nodes: startDoc.nodes.map((n) =>
          ids.includes(n.id) ? translateNode(n, snapped.delta.x, snapped.delta.y) : n,
        ),
      });
      return;
    }
    if (drag.nodeId) {
      const dx = point.x - drag.start.x;
      const dy = point.y - drag.start.y;
      drag.start = point;
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          selectedIds.includes(n.id) || n.id === drag.nodeId ? translateNode(n, dx, dy) : n,
        ),
      }));
    }
  };
  return {
    ...prev,
    onPointerMove,
  };
}
