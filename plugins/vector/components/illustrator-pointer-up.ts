import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { activeArtboard } from '../functions/illustrator/active-artboard';
import { boundingBoxTransform } from '../functions/illustrator/bounding-box-transform';
import { createArtboard } from '../functions/illustrator/create-artboard';
import { cycleShapeCornerType } from '../functions/illustrator/cycle-shape-corner-type';
import { dragShapeBounds } from '../functions/illustrator/drag-shape-bounds';
import { convertAnchorAtPoint, editCurvaturePath } from '../functions/illustrator/drawing';
import { lassoSelect } from '../functions/illustrator/lasso-select';
import { marqueeSelect } from '../functions/illustrator/marquee-select';
import { newId, translateNode } from '../functions/illustrator/model';
import { tildeDuplicateOffsets } from '../functions/illustrator/tilde-duplicate-offsets';
import type { useIllustratorPointerMove } from './illustrator-pointer-move';

/** Canvas pointer-up drag completion.
 * Split from IllustratorPanel.tsx (ratchet god-file split); behaviour
 * is unchanged, stages chain via ReturnType. */
export function useIllustratorPointerUp(prev: ReturnType<typeof useIllustratorPointerMove>) {
  const {
    doc,
    setDoc,
    tool,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    anchorSelection,
    setAnchorSelection,
    setSelectedSegment,
    view,
    setStatus,
    setSessionFlags,
    setLastTransform,
    setPenSession,
    setStrokePreviewState,
    dragRef,
    pushHistory,
    commit,
    selectOnly,
    selectMany,
    toCanvas,
    point0,
    addNode,
    runShapeBuilder,
    snappedPoint,
    shapeNode,
    finishFreehand,
    finishDrawingStroke,
    finishPaintbrush,
    addText,
  } = prev;
  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    setStrokePreviewState(null);
    if (
      drag?.startDoc &&
      (drag.creating === 'gradient' || drag.creating?.startsWith('mesh-point:'))
    ) {
      pushHistory(
        drag.creating === 'gradient' ? 'Gradient vector' : 'Move mesh point',
        drag.startDoc,
      );
      setSessionFlags((flags) => ({ ...flags, dirty: true }));
      dragRef.current = null;
      return;
    }
    if (drag?.creating === 'direct-marquee') {
      const end = toCanvas(event);
      const rect = {
        x: Math.min(drag.start.x, end.x),
        y: Math.min(drag.start.y, end.y),
        width: Math.abs(end.x - drag.start.x),
        height: Math.abs(end.y - drag.start.y),
      };
      if (rect.width > 2 || rect.height > 2) {
        const result = marqueeSelect(doc, rect, 'anchors');
        const refs = event.shiftKey
          ? [
              ...anchorSelection,
              ...result.anchors.filter(
                (r) =>
                  !anchorSelection.some(
                    (a) =>
                      a.nodeId === r.nodeId && a.subpath === r.subpath && a.anchor === r.anchor,
                  ),
              ),
            ]
          : result.anchors;
        setAnchorSelection(refs);
        setSelectedSegment(null);
        setSelectedIds([...new Set(refs.map((r) => r.nodeId))]);
        setSelectedId(refs[refs.length - 1]?.nodeId ?? null);
        setStatus(`Direct Selection: ${refs.length} anchors`);
      }
      dragRef.current = null;
      return;
    }
    if (drag?.startDoc && (drag.direct || drag.boundsDrag || drag.objectIds)) {
      const end = toCanvas(event);
      const moved = Math.hypot(end.x - drag.start.x, end.y - drag.start.y) > 0.5 / view.scale;
      if (moved && drag.recordUndo !== false) {
        pushHistory(drag.undoLabel ?? 'Edit', drag.startDoc);
        setSessionFlags((flags) => ({ ...flags, dirty: true }));
      } else if (!moved) {
        setDoc(drag.startDoc);
      }
      if (drag.boundsDrag) {
        const spec = boundingBoxTransform(drag.boundsDrag.bounds, drag.boundsDrag.handle, end, {
          alt: event.altKey,
          shift: event.shiftKey,
          ctrl: event.ctrlKey || event.metaKey,
          startPoint: drag.start,
        });
        if (drag.boundsDrag.handle === 'rotate' && event.shiftKey)
          spec.rotation = Math.round(spec.rotation / 15) * 15;
        setLastTransform(spec);
      }
      dragRef.current = null;
      return;
    }
    if (drag?.shapeWidget && drag.startDoc) {
      const end = toCanvas(event);
      const moved = Math.hypot(end.x - drag.start.x, end.y - drag.start.y);
      if (drag.shapeWidget.widget.kind === 'corner' && moved <= 3 / view.scale) {
        const { nodeId, widget, startNode } = drag.shapeWidget;
        const next = cycleShapeCornerType(startNode, widget.index ?? 0);
        setDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => (n.id === nodeId ? next : n)),
        }));
        setStatus('Corner type cycled (round → inverted → chamfer)');
      }
      pushHistory('Live Shape widget', drag.startDoc);
      setSessionFlags((flags) => ({ ...flags, dirty: true }));
      dragRef.current = null;
      return;
    }
    if (tool === 'free-transform' && drag?.freeTransform && drag.startDoc) {
      pushHistory('Free Transform', drag.startDoc);
      setSessionFlags((flags) => ({ ...flags, dirty: true }));
      dragRef.current = null;
      return;
    }
    if (drag?.startDoc && (tool === 'warp' || tool === 'reshape' || tool === 'puppet')) {
      pushHistory(tool === 'puppet' ? 'Puppet Warp' : 'Warp brush', drag.startDoc);
      dragRef.current = null;
      return;
    }
    if (drag?.creating === 'pen-anchor') {
      const end = snappedPoint(toCanvas(event));
      const handle = { x: end.x - drag.start.x, y: end.y - drag.start.y };
      setPenSession((session) =>
        session
          ? {
              ...session,
              anchors: [
                ...session.anchors,
                {
                  point: drag.start,
                  handle: Math.hypot(handle.x, handle.y) > 2 / view.scale ? handle : undefined,
                  breakHandles: event.altKey || undefined,
                },
              ],
            }
          : session,
      );
      dragRef.current = null;
      return;
    }
    if (tool === 'anchor-point' && drag?.anchorNodeId) {
      const node = doc.nodes.find((n) => n.id === drag.anchorNodeId);
      const end = toCanvas(event);
      const dragged = Math.hypot(end.x - drag.start.x, end.y - drag.start.y) > 3 / view.scale;
      if (node) {
        const next = convertAnchorAtPoint(
          node,
          drag.start,
          dragged ? end : undefined,
          12 / view.scale,
        );
        if (next) {
          commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) });
          selectOnly(node.id);
          setStatus(dragged ? 'Handle dragged' : 'Anchor converted');
        }
      }
      dragRef.current = null;
      return;
    }
    if (tool === 'curvature' && drag?.curvatureEdit) {
      const node = doc.nodes.find((n) => n.id === drag.curvatureEdit?.nodeId);
      if (node?.kind === 'path') {
        const next = editCurvaturePath(node, 0, {
          action: 'move',
          anchorIndex: drag.curvatureEdit.anchorIndex,
          to: snappedPoint(toCanvas(event)),
        });
        if (next) commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) });
      }
      dragRef.current = null;
      return;
    }
    if (
      (tool === 'smooth' ||
        tool === 'path-eraser' ||
        tool === 'join' ||
        tool === 'blob' ||
        tool === 'eraser' ||
        tool === 'knife') &&
      drag?.pen &&
      drag.pen.length > 1
    ) {
      finishDrawingStroke(tool, drag.pen, drag.samples ?? [], event.altKey);
      dragRef.current = null;
      return;
    }
    if (tool === 'lasso' && drag?.pen && drag.pen.length > 2) {
      const result = lassoSelect(doc, drag.pen, 'objects');
      selectMany(result.nodeIds);
      setStatus(`Lasso: ${result.nodeIds.length} selected`);
      dragRef.current = null;
      return;
    }
    if (drag?.creating === 'marquee') {
      const end = toCanvas(event);
      const rect = {
        x: Math.min(drag.start.x, end.x),
        y: Math.min(drag.start.y, end.y),
        width: Math.abs(end.x - drag.start.x),
        height: Math.abs(end.y - drag.start.y),
      };
      if (rect.width > 2 || rect.height > 2) {
        const result = marqueeSelect(doc, rect, 'objects', event.altKey);
        selectMany(
          event.shiftKey ? [...new Set([...selectedIds, ...result.nodeIds])] : result.nodeIds,
        );
        setStatus(`Marquee: ${result.nodeIds.length} selected`);
      } else selectOnly(null);
      dragRef.current = null;
      return;
    }
    if (tool === 'paintbrush' && drag?.pen && drag.pen.length > 2) {
      finishPaintbrush(drag.pen, drag.pressures ?? []);
      dragRef.current = null;
      return;
    }
    if (tool === 'shape-builder' && drag?.pen) {
      fireAndForget(
        'run illustrator shape builder',
        runShapeBuilder(drag.pen, event.altKey, event.shiftKey),
      );
      dragRef.current = null;
      return;
    }
    if ((tool === 'pencil' || tool === 'shaper') && drag?.pen && drag.pen.length > 2) {
      finishFreehand(drag.pen, tool, drag.pressures ?? []);
      dragRef.current = null;
      return;
    }
    if (tool === 'artboard' && drag?.creating === 'artboard-new') {
      const end = snappedPoint(toCanvas(event));
      const width = Math.abs(end.x - drag.start.x);
      const height = Math.abs(end.y - drag.start.y);
      if (width > 4 && height > 4) {
        commit(
          createArtboard(doc, {
            rect: {
              x: Math.min(drag.start.x, end.x),
              y: Math.min(drag.start.y, end.y),
              width,
              height,
            },
          }),
        );
        setStatus(`Artboard ${Math.round(width)}×${Math.round(height)}`);
      } else {
        // Click: preset-sized board centred on the click.
        const board = activeArtboard(doc);
        commit(
          createArtboard(doc, {
            rect: {
              x: point0(event).x - board.width / 2,
              y: point0(event).y - board.height / 2,
              width: board.width,
              height: board.height,
            },
          }),
        );
      }
      dragRef.current = null;
    } else if (tool === 'artboard' && drag?.creating?.startsWith('artboard-move:')) {
      if (drag.startDoc) pushHistory('Move artboard', drag.startDoc);
      dragRef.current = null;
    } else if (drag?.creating === 'text-area') {
      const end = snappedPoint(toCanvas(event));
      const width = Math.abs(end.x - drag.start.x);
      const height = Math.abs(end.y - drag.start.y);
      const start = drag.start;
      fireAndForget(
        'prompt illustrator text',
        promptText({
          title: width > 10 && height > 10 ? 'Area type text' : 'Type text',
        }).then((text) => {
          if (!text) return;
          if (width > 10 && height > 10)
            void addText(
              text,
              { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y) },
              { mode: 'area', width, height },
            );
          else void addText(text, start, { mode: 'point' });
        }),
      );
      dragRef.current = null;
    } else if (drag?.creating) {
      const end = snappedPoint(toCanvas(event));
      const node = shapeNode(drag.creating, drag.start, end, event, drag.shapeSpec);
      const bounds = dragShapeBounds(drag.start, end);
      if (bounds.width > 2 || bounds.height > 2) {
        if (drag.tilde) {
          const copies = tildeDuplicateOffsets(
            { x: end.x - drag.start.x, y: end.y - drag.start.y },
            4,
          ).map((offset) => ({
            ...translateNode(structuredClone(node), offset.x, offset.y),
            id: newId(),
          }));
          commit({
            ...doc,
            nodes: [
              ...doc.nodes,
              { ...node, layerId: doc.activeLayerId },
              ...copies.map((c) => ({ ...c, layerId: doc.activeLayerId })),
            ],
          });
          selectOnly(node.id);
        } else addNode(node);
      }
      dragRef.current = null;
    } else if (drag && !drag.pen) {
      dragRef.current = null;
    }
  };

  return {
    ...prev,
    onPointerUp,
  };
}
