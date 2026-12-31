import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  blobOutline,
  buildPenSubpath,
  continuePenPath,
  curvatureSubpath,
  editPathWithPencil,
  erasePathSections,
  eraserStroke,
  joinWithBrush,
  knifeCut,
  mergeBlob,
  pencilSubpath,
  type StylusSample,
  smoothSubpaths,
} from '../functions/illustrator/drawing';
import {
  fillItem,
  newId,
  nodeBounds,
  nodeSubpaths,
  normalizeDocument,
  solidPaint,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../functions/illustrator/model';
import { pencilWidthPoints } from '../functions/illustrator/pencil-width-points';
import { recogniseShape } from '../functions/illustrator/recognise-shape';
import { ILLUSTRATOR_TEXT_FONT_SIZE } from '../functions/illustrator/text';
import { useVectorOps } from './illustrator/use-vector-ops';
import { useVectorSlice5 } from './illustrator/use-vector-slice5';
import type { useIllustratorSelection } from './illustrator-selection';
import type { Tool } from './illustrator-state';
import { hitNode } from './illustrator-state';

/** Finishing pen/curvature/freehand/drawing strokes, slice-5 and vector ops, and text creation/layout. Defined before pointer-down, which calls these handlers.
 * Split from IllustratorPanel.tsx (ratchet god-file split); behaviour
 * is unchanged, stages chain via ReturnType. */
export function useIllustratorFinish(prev: ReturnType<typeof useIllustratorSelection>) {
  const {
    client,
    doc,
    setDoc,
    setSelectedId,
    setSelectedIds,
    view,
    setStatus,
    setSidebarTab,
    currentBrushId,
    isolation,
    setIsolation,
    drawingOptions,
    drawingMode,
    penSession,
    setPenSession,
    curvatureSession,
    setCurvatureSession,
    docRef,
    dragRef,
    commit,
    selected,
    selection,
    selectOnly,
    addNode,
    currentAppearance,
    shaperScribbleGesture,
  } = prev;
  const finishPen = (closed: boolean) => {
    const session = penSession;
    setPenSession(null);
    dragRef.current = null;
    if (!session || session.anchors.length === 0) return;
    if (session.continueFrom) {
      const node = doc.nodes.find((n) => n.id === session.continueFrom?.nodeId);
      if (node) {
        const next = continuePenPath(
          node,
          session.continueFrom.subpathIndex,
          session.continueFrom.atStart,
          session.anchors,
          8 / view.scale,
        );
        commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) });
        selectOnly(node.id);
        setStatus('Path continued');
      }
      return;
    }
    if (session.anchors.length < 2) return;
    addNode({
      kind: 'path',
      id: newId(),
      name: 'Path',
      subpaths: [buildPenSubpath(session.anchors, closed)],
      appearance: currentAppearance(false),
      visible: true,
      locked: false,
    });
    setStatus(closed ? 'Closed path' : 'Path');
  };

  const finishCurvature = () => {
    const session = curvatureSession;
    setCurvatureSession(null);
    if (!session || session.points.length < 2) return;
    addNode({
      kind: 'path',
      id: newId(),
      name: 'Curvature path',
      subpaths: [curvatureSubpath(session.points, session.corners, false)],
      appearance: currentAppearance(false),
      visible: true,
      locked: false,
    });
    setStatus('Curvature path');
  };
  const finishFreehand = (points: Vec[], kind: 'pencil' | 'shaper', pressures: number[] = []) => {
    if (kind === 'pencil') {
      if (drawingOptions.pencilEditSelected && selected?.kind === 'path') {
        const edited = editPathWithPencil(selected, points, drawingOptions.pencilEditRange);
        if (edited) {
          commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === selected.id ? edited : n)) });
          setStatus('Pencil edited selected path');
          return;
        }
      }
      const { subpath, closed } = pencilSubpath(points, drawingOptions, 12 / view.scale);
      const appearance = currentAppearance(closed || drawingOptions.pencilFillNew);
      // Stylus pressure width: variable-width profile on the stroke.
      if (drawingOptions.pencilPressureWidth && pressures.length > 1) {
        appearance.items = appearance.items.map((item) =>
          item.kind === 'stroke' && item.stroke
            ? {
                ...item,
                stroke: {
                  ...item.stroke,
                  widthPoints: pencilWidthPoints(
                    points,
                    pressures,
                    item.stroke.weight,
                    Math.max(drawingOptions.pressureVariation, 60),
                  ),
                  pressureSamples: pressures,
                },
              }
            : item,
        );
      }
      const node: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Pencil path',
        subpaths: [subpath],
        appearance,
        visible: true,
        locked: false,
      };
      addNode(node);
      if (!drawingOptions.pencilKeepSelected) selectOnly(null);
      setStatus(closed ? 'Pencil closed path' : 'Pencil path');
      return;
    }
    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    const close =
      points.length > 3 &&
      firstPoint !== undefined &&
      lastPoint !== undefined &&
      Math.hypot(firstPoint.x - lastPoint.x, firstPoint.y - lastPoint.y) < 12 / view.scale;
    if (close) {
      const recognised = recogniseShape(points);
      const xs = points.map((pt) => pt.x);
      const ys = points.map((pt) => pt.y);
      const recognisedNode: VectorNode = {
        kind: 'shape',
        id: newId(),
        name: recognised.shape,
        shape: recognised.shape,
        x: Math.min(...xs),
        y: Math.min(...ys),
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
        sides: recognised.sides || 6,
        appearance: currentAppearance(true),
        visible: true,
        locked: false,
      };
      const existingGroup = doc.nodes.find(
        (n) =>
          n.kind === 'group' &&
          n.shaper &&
          recognisedNode.kind === 'shape' &&
          (() => {
            const b = nodeBounds(n);
            return (
              recognisedNode.x < b.x + b.width &&
              recognisedNode.x + recognisedNode.width > b.x &&
              recognisedNode.y < b.y + b.height &&
              recognisedNode.y + recognisedNode.height > b.y
            );
          })(),
      );
      if (existingGroup?.kind === 'group') {
        commit({
          ...doc,
          nodes: doc.nodes.map((n) =>
            n.id === existingGroup.id
              ? { ...existingGroup, children: [...existingGroup.children, recognisedNode] }
              : n,
          ),
        });
        selectOnly(existingGroup.id);
      } else {
        void client.illustrator.shaperGroup
          .mutate({
            document: { ...doc, nodes: [...doc.nodes, recognisedNode] } as never,
            ids: [recognisedNode.id],
          })
          .then((result) => {
            if (result.groupId) {
              commit(result.document as VectorDocument);
              selectOnly(result.groupId);
            } else addNode(recognisedNode);
          })
          .catch(() => addNode(recognisedNode));
      }
      setStatus(`Shaper recognised ${recognised.shape}`);
      return;
    }
    // Open scribble across shapes: combine/delete via the Shaper group.
    void shaperScribbleGesture(points).then((handled) => {
      if (!handled) setStatus('Shaper: draw a closed shape, or scribble across shapes');
    });
  };
  const finishDrawingStroke = (
    toolId: Tool,
    points: Vec[],
    samples: StylusSample[],
    alt: boolean,
  ) => {
    const radius = drawingOptions.brushSize / 2;
    if (toolId === 'join') {
      const result = joinWithBrush(doc, points, radius);
      if (result.joinedIds.length) {
        commit(result.document);
        selectOnly(result.joinedIds[0] ?? null);
        setStatus('Joined');
      } else setStatus('Join: brush over two endpoints');
      return;
    }
    if (toolId === 'eraser') {
      commit(eraserStroke(doc, points, drawingOptions, samples));
      setStatus('Erased');
      return;
    }
    if (toolId === 'blob') {
      const blob: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Blob brush',
        subpaths: [blobOutline(points, drawingOptions, samples)],
        appearance: currentAppearance(true),
        visible: true,
        locked: false,
      };
      if (drawingMode !== 'normal') {
        addNode(blob);
      } else {
        const merged = mergeBlob(doc, blob);
        commit(merged.document);
        selectOnly(merged.mergedInto ?? blob.id);
        setStatus(merged.mergedInto ? 'Blob merged' : 'Blob brush');
      }
      return;
    }
    const target =
      (selected && (selected.kind === 'path' || selected.kind === 'shape') ? selected : null) ??
      hitNode(doc, points[0] ?? { x: 0, y: 0 }) ??
      hitNode(doc, points[Math.floor(points.length / 2)] ?? { x: 0, y: 0 });
    if (!target) {
      setStatus('Drag over artwork');
      return;
    }
    if (toolId === 'smooth' && target.kind === 'path') {
      const next: VectorNode = {
        ...target,
        subpaths: smoothSubpaths(target.subpaths, points, radius, drawingOptions),
      };
      commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === target.id ? next : n)) });
      selectOnly(target.id);
      setStatus('Smoothed');
    } else if (toolId === 'path-eraser') {
      const pieces = erasePathSections(target, points, radius);
      const at = doc.nodes.findIndex((n) => n.id === target.id);
      const nodes = [...doc.nodes];
      nodes.splice(at, 1, ...pieces);
      commit({ ...doc, nodes });
      if (pieces[0]) selectOnly(pieces[0]?.id ?? null);
      setStatus('Path erased');
    } else if (toolId === 'knife') {
      const pieces = knifeCut(target, points, alt);
      if (pieces.length > 1) {
        const at = doc.nodes.findIndex((n) => n.id === target.id);
        const nodes = [...doc.nodes];
        nodes.splice(at, 1, ...pieces);
        commit({ ...doc, nodes });
        selectOnly(pieces[0]?.id ?? null);
        setStatus(`Knife cut into ${pieces.length}`);
      } else setStatus('Knife: drag through an object');
    }
  };
  const {
    finishPaintbrush,
    widthToolDown,
    widthToolDrag,
    exitIsolation,
    editSymbol,
    editGroup,
    placeSymbol,
  } = useVectorSlice5({
    doc,
    docRef,
    commit,
    setDoc,
    selection,
    selectOnly,
    setStatus,
    addNode,
    hitNode,
    viewScale: view.scale,
    currentBrushId,
    isolation,
    setIsolation,
    dragRef,
  });
  const {
    applyToSelection,
    transformSelection,
    promptNumber,
    pathfinderOp,
    offsetSelection,
    outlineStrokeSelection,
    lastTransformRef,
  } = useVectorOps({
    doc,
    commit,
    selection,
    selected,
    setSelectedIds,
    setSelectedId,
    setStatus,
    client,
  });
  const relayoutText = async (nextDoc: VectorDocument, nodeId: string) => {
    try {
      const node = nextDoc.nodes.find((n) => n.id === nodeId);
      const result =
        node?.kind === 'text' && node.threadNextId
          ? await client.illustrator.layoutThread.mutate({ document: nextDoc as never, nodeId })
          : await client.illustrator.layoutText.mutate({ document: nextDoc as never, nodeId });
      setDoc(normalizeDocument(result.document));
      setStatus('Type laid out (HarfBuzz)');
    } catch {
      setStatus('Live text (sign in for HarfBuzz layout)');
    }
  };
  const applyText = (nextDoc: VectorDocument, nodeId: string) => {
    commit(nextDoc);
    fireAndForget('relayout text', relayoutText(nextDoc, nodeId));
  };
  const addText = async (
    text: string,
    point: Vec,
    opts: {
      mode?: 'point' | 'area' | 'vertical' | undefined;
      width?: number | undefined;
      height?: number | undefined;
    } = {},
  ) => {
    const node: VectorNode = {
      kind: 'text',
      id: newId(),
      name: text.slice(0, 24),
      text,
      x: point.x,
      y: point.y,
      fontSize: ILLUSTRATOR_TEXT_FONT_SIZE.point,
      mode: opts.mode ?? 'point',
      width: opts.width,
      height: opts.height,
      appearance: { items: [fillItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    const nextDoc = { ...docRef.current, nodes: [...docRef.current.nodes, node] };
    commit(nextDoc);
    selectOnly(node.id);
    setSidebarTab('type');
    await relayoutText(nextDoc, node.id);
  };
  const addTextOnPath = async (text: string, hit: VectorNode) => {
    const bounds = nodeBounds(hit);
    const node: VectorNode = {
      kind: 'text',
      id: newId(),
      name: text.slice(0, 24),
      text,
      x: bounds.x,
      y: bounds.y,
      fontSize: ILLUSTRATOR_TEXT_FONT_SIZE.path,
      mode: 'path',
      pathSubpaths: nodeSubpaths(hit),
      pathEffect: 'rainbow',
      appearance: { items: [fillItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    const nextDoc = { ...docRef.current, nodes: [...docRef.current.nodes, node] };
    commit(nextDoc);
    selectOnly(node.id);
    setSidebarTab('type');
    await relayoutText(nextDoc, node.id);
  };
  return {
    ...prev,
    finishPen,
    finishCurvature,
    finishFreehand,
    finishDrawingStroke,
    finishPaintbrush,
    widthToolDown,
    widthToolDrag,
    exitIsolation,
    editSymbol,
    editGroup,
    placeSymbol,
    applyToSelection,
    transformSelection,
    promptNumber,
    pathfinderOp,
    offsetSelection,
    outlineStrokeSelection,
    lastTransformRef,
    relayoutText,
    applyText,
    addText,
    addTextOnPath,
  };
}
