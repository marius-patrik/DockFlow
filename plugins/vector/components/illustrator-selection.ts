import { alignNodeToPixelGrid } from '../functions/illustrator/align-node-to-pixel-grid';
import { constrainAngle } from '../functions/illustrator/constrain-angle';
import { createShapeNode } from '../functions/illustrator/create-shape-node';
import { documentDefaultAppearance } from '../functions/illustrator/document-default-appearance';
import { dragShapeBounds } from '../functions/illustrator/drag-shape-bounds';
import { insertWithDrawingMode } from '../functions/illustrator/drawing';
import { livePaintHit } from '../functions/illustrator/live-paint-hit';
import {
  type Appearance,
  defaultAppearance,
  newId,
  nodeBounds,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../functions/illustrator/model';
import { paintBaseColor } from '../functions/illustrator/paint-base-color';
import { pickPaintAt } from '../functions/illustrator/pick-paint-at';
import { proxyPaint } from '../functions/illustrator/proxy-paint';
import { rotateViewPoint } from '../functions/illustrator/rotate-view-point';
import type { PrimitiveKind, ShapeSpec } from '../functions/illustrator/shapes';
import { snapDrawingPointComplete } from '../functions/illustrator/snap-drawing-point-complete';
import { starCreationRatio } from '../functions/illustrator/star-creation-ratio';
import type { Tool, useIllustratorState } from './illustrator-state';
import { hitNode } from './illustrator-state';

/** Derived selection, appearance application, live-paint/shape-builder/shaper gestures and shape construction.
 * Split from IllustratorPanel.tsx (ratchet god-file split); behaviour
 * is unchanged, stages chain via ReturnType. */
export function useIllustratorSelection(prev: ReturnType<typeof useIllustratorState>) {
  const {
    client,
    doc,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    setAnchorSelection,
    setSelectedSegment,
    view,
    setStatus,
    setPreviousIds,
    drawingOptions,
    drawingMode,
    paintOptions,
    setPaintOptions,
    paintSelection,
    setPaintSelection,
    commit,
  } = prev;
  const selected = doc.nodes.find((n) => n.id === selectedId) ?? null;
  const selection = doc.nodes.filter((n) => selectedIds.includes(n.id));
  const selectOnly = (id: string | null) => {
    setPreviousIds(selectedIds);
    setSelectedId(id);
    setSelectedIds(id ? [id] : []);
    setAnchorSelection([]);
    setSelectedSegment(null);
  };
  const selectMany = (ids: string[]) => {
    setPreviousIds(selectedIds);
    setSelectedIds(ids);
    setSelectedId(ids[ids.length - 1] ?? null);
    setAnchorSelection([]);
    setSelectedSegment(null);
  };
  const applyAppearance = (appearance: Appearance) => {
    if (!selected) return;
    const fill = paintBaseColor(proxyPaint(appearance, 'fill'), doc.swatches);
    commit({
      ...doc,
      recentColors: fill
        ? [fill, ...doc.recentColors.filter((c) => c !== fill)].slice(0, 12)
        : doc.recentColors,
      nodes: doc.nodes.map((n) => (n.id === selected.id ? { ...n, appearance } : n)),
    });
  };
  const applyNode = (node: VectorNode) =>
    commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? node : n)) });
  const toCanvas = (event: React.PointerEvent): Vec => {
    const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    let point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    if (doc.viewPrefs.viewRotation !== 0) {
      point = rotateViewPoint(
        point,
        { x: rect.width / 2, y: rect.height / 2 },
        -doc.viewPrefs.viewRotation,
      );
    }
    return {
      x: (point.x - view.offsetX) / view.scale,
      y: (point.y - view.offsetY) / view.scale,
    };
  };
  const point0 = toCanvas;
  const addNode = (rawNode: VectorNode) => {
    const node = doc.viewPrefs.alignNewObjectsToPixelGrid ? alignNodeToPixelGrid(rawNode) : rawNode;
    const placed = insertWithDrawingMode(
      doc,
      node,
      drawingMode,
      drawingMode === 'normal' ? null : selectedId,
    );
    commit(placed.document);
    if (drawingMode !== 'inside') selectOnly(node.id);
  };
  const currentAppearance = (filled: boolean) =>
    selected
      ? structuredClone(selected.appearance)
      : filled
        ? documentDefaultAppearance(doc)
        : { items: [strokeItem(solidPaint('#1c1c1e'))], opacity: 1 };

  // --- Shape Builder / Live Paint / Shaper (parity §3, slice 15) ---
  const livePaintGroup = selected?.kind === 'group' && selected.livePaint ? selected : null;
  const shaperGroup = selected?.kind === 'group' && selected.shaper ? selected : null;
  const paintServerError = () =>
    setStatus('Shape Builder / Live Paint needs sign-in (server Clipper2)');
  const runShapeBuilder = async (gesture: Vec[], alt: boolean, shift: boolean) => {
    const operands = selection.length ? selection : doc.nodes;
    if (alt && shift) {
      const picked = pickPaintAt(doc, gesture[0] ?? { x: 0, y: 0 });
      const color = picked ? paintBaseColor(picked, doc.swatches) : null;
      if (color) {
        setPaintOptions({ ...paintOptions, fillColor: color });
        setStatus(`Picked fill ${color}`);
      } else setStatus('No fill to pick there');
      return;
    }
    try {
      const result = await client.illustrator.shapeBuilder.mutate({
        document: doc as never,
        ids: operands.map((n) => n.id),
        gesture,
        mode: alt ? 'delete' : 'merge',
        fill: solidPaint(paintOptions.fillColor),
        gap: paintOptions.builderGap,
      });
      if (!result.mergedFaces) {
        setStatus('Shape Builder: drag across faces of selected shapes');
        return;
      }
      commit(result.document as VectorDocument);
      selectMany(result.nodeIds);
      setStatus(
        alt ? 'Shape Builder: face deleted' : `Shape Builder: merged ${result.mergedFaces} faces`,
      );
    } catch {
      paintServerError();
    }
  };
  const makeLivePaintFromSelection = async () => {
    const operands = selection.length ? selection : doc.nodes;
    try {
      const result = await client.illustrator.livePaintMake.mutate({
        document: doc as never,
        ids: operands.map((n) => n.id),
        gapSize: paintOptions.gapSize,
        gap: paintOptions.gap,
      });
      if (result.groupId) {
        commit(result.document as VectorDocument);
        selectOnly(result.groupId);
        setStatus('Live Paint group created: click faces to fill, edges to stroke');
      } else setStatus('Live Paint: select overlapping artwork first');
    } catch {
      paintServerError();
    }
  };
  const livePaintClick = async (point: Vec) => {
    try {
      let document = doc;
      let groupId = livePaintGroup?.id ?? null;
      if (!groupId) {
        const hit = hitNode(doc, point);
        const operands =
          selection.length >= 2
            ? selection
            : doc.nodes.filter((n) => {
                if (!hit) return false;
                const a = nodeBounds(n);
                const b = nodeBounds(hit);
                return (
                  a.x < b.x + b.width &&
                  a.x + a.width > b.x &&
                  a.y < b.y + b.height &&
                  a.y + a.height > b.y
                );
              });
        if (operands.length < 1) {
          setStatus('Live Paint: click overlapping artwork');
          return;
        }
        const made = await client.illustrator.livePaintMake.mutate({
          document: doc as never,
          ids: operands.map((n) => n.id),
          gapSize: paintOptions.gapSize,
          gap: paintOptions.gap,
        });
        if (!made.groupId) return;
        document = made.document as VectorDocument;
        groupId = made.groupId;
      }
      const hit = livePaintHit(document, groupId, point, 6 / view.scale);
      const result = hit.edgeId
        ? await client.illustrator.livePaintPaintEdge.mutate({
            document: document as never,
            groupId,
            edgeId: hit.edgeId,
            stroke: solidPaint(paintOptions.fillColor),
          })
        : await client.illustrator.livePaintPaintFace.mutate({
            document: document as never,
            groupId,
            point,
            fill: solidPaint(paintOptions.fillColor),
          });
      commit(result.document as VectorDocument);
      selectOnly(groupId);
      setStatus(hit.edgeId ? 'Live Paint edge stroked' : 'Live Paint face filled');
    } catch {
      paintServerError();
    }
  };
  const livePaintSelectClick = (point: Vec) => {
    const group =
      livePaintGroup ??
      doc.nodes.find(
        (n) =>
          n.kind === 'group' &&
          n.livePaint &&
          livePaintHit(doc, n.id, point, 6 / view.scale).faceId,
      );
    if (!group || group.kind !== 'group') {
      setStatus('Live Paint Selection: click a Live Paint group face or edge');
      return;
    }
    const hit = livePaintHit(doc, group.id, point, 6 / view.scale);
    setPaintSelection({ groupId: group.id, ...hit });
    selectOnly(group.id);
    setStatus(
      hit.edgeId
        ? 'Live Paint edge selected'
        : hit.faceId
          ? 'Live Paint face selected'
          : 'Nothing there',
    );
  };
  const recolourPaintSelection = async () => {
    if (!paintSelection) return;
    try {
      const result = paintSelection.edgeId
        ? await client.illustrator.livePaintPaintEdge.mutate({
            document: doc as never,
            groupId: paintSelection.groupId,
            edgeId: paintSelection.edgeId,
            stroke: solidPaint(paintOptions.fillColor),
          })
        : await client.illustrator.livePaintPaintFace.mutate({
            document: doc as never,
            groupId: paintSelection.groupId,
            faceId: paintSelection.faceId ?? undefined,
            fill: solidPaint(paintOptions.fillColor),
          });
      commit(result.document as VectorDocument);
      setStatus('Recoloured');
    } catch {
      paintServerError();
    }
  };
  const shaperScribbleGesture = async (points: Vec[]): Promise<boolean> => {
    // Scribble over a Shaper group, or over plain shapes (grouped first).
    const group =
      shaperGroup ??
      doc.nodes.find(
        (n) =>
          n.kind === 'group' &&
          n.shaper &&
          points.some((p) => {
            const b = nodeBounds(n);
            return p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
          }),
      );
    try {
      let document = doc;
      let groupId = group?.id ?? null;
      if (!groupId) {
        const touched = doc.nodes.filter((n) => {
          const b = nodeBounds(n);
          return points.some(
            (p) => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height,
          );
        });
        if (!touched.length) return false;
        const made = await client.illustrator.shaperGroup.mutate({
          document: doc as never,
          ids: touched.map((n) => n.id),
        });
        if (!made.groupId) return false;
        document = made.document as VectorDocument;
        groupId = made.groupId;
      }
      const result = await client.illustrator.shaperScribble.mutate({
        document: document as never,
        groupId,
        points,
      });
      if (result.action === 'none') return false;
      commit(result.document as VectorDocument);
      selectOnly(groupId);
      setStatus(result.action === 'combine' ? 'Shaper: shapes combined' : 'Shaper: region deleted');
      return true;
    } catch {
      paintServerError();
      return true;
    }
  };
  const snappedPoint = (point: Vec): Vec =>
    snapDrawingPointComplete(doc, point, {
      tolerance: 6 / view.scale,
      snapToPoint: drawingOptions.snapToPoint,
      snapToGrid: doc.viewPrefs.snapToGrid,
      gridSpacing: doc.viewPrefs.gridSpacing,
      snapToPixel: doc.viewPrefs.snapToPixel,
      snapToGlyph: drawingOptions.snapToGlyph,
      snapToIntersection: drawingOptions.snapToIntersection,
      snapToTangent: drawingOptions.snapToTangent,
    }).point;
  const selectionBounds = () => {
    const nodes = selection.length ? selection : selected ? [selected] : [];
    if (!nodes.length) return null;
    const boxes = nodes.map((n) =>
      nodeBounds(n, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric'),
    );
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return {
      x,
      y,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
    };
  };
  const ToolKind: Partial<Record<Tool, PrimitiveKind>> = {
    rect: 'rectangle',
    'rounded-rect': 'rounded-rectangle',
    ellipse: 'ellipse',
    line: 'line',
    polygon: 'polygon',
    star: 'star',
    arc: 'arc',
    spiral: 'spiral',
    'grid-rect': 'rectangular-grid',
    'grid-polar': 'polar-grid',
    flare: 'flare',
  };
  const shapeNode = (
    creating: string,
    start: Vec,
    end: Vec,
    event: React.PointerEvent,
    spec?: ShapeSpec,
  ): VectorNode => {
    const kind = ToolKind[creating as Tool] ?? 'rectangle';
    const constrainedEnd = kind === 'line' && event.shiftKey ? constrainAngle(start, end) : end;
    const bounds =
      kind === 'star' && spec?.frozenBounds
        ? spec.frozenBounds
        : dragShapeBounds(start, constrainedEnd, {
            fromCentre: event.altKey,
            constrain: event.shiftKey && kind !== 'line',
          });
    const starRatio =
      kind === 'star'
        ? (spec?.starInnerRatio ?? starCreationRatio(spec?.sides ?? 5, { alt: event.altKey }))
        : undefined;
    return createShapeNode(
      {
        kind,
        sides: kind === 'star' ? 5 : 6,
        cornerRadius: kind === 'rounded-rectangle' ? 16 : undefined,
        ...spec,
        ...bounds,
        ...(starRatio !== undefined ? { starInnerRatio: starRatio } : {}),
        ...(kind === 'line'
          ? {
              x: start.x,
              y: start.y,
              width: constrainedEnd.x - start.x,
              height: constrainedEnd.y - start.y,
            }
          : {}),
      },
      selected?.appearance ? structuredClone(selected.appearance) : defaultAppearance(),
      newId,
    );
  };

  return {
    ...prev,
    selected,
    selection,
    selectOnly,
    selectMany,
    applyAppearance,
    applyNode,
    toCanvas,
    point0,
    addNode,
    currentAppearance,
    livePaintGroup,
    shaperGroup,
    paintServerError,
    runShapeBuilder,
    makeLivePaintFromSelection,
    livePaintClick,
    livePaintSelectClick,
    recolourPaintSelection,
    shaperScribbleGesture,
    snappedPoint,
    selectionBounds,
    ToolKind,
    shapeNode,
  };
}
