import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { applyEffectToSelection } from '../functions/illustrator/apply-effect-to-selection';
import { applySymbolismTool } from '../functions/illustrator/apply-symbolism-tool';
import { boundingBoxHit } from '../functions/illustrator/bounding-box-hit';
import { cloneAppearance } from '../functions/illustrator/clone-appearance';
import { copyNodes } from '../functions/illustrator/copy-nodes';
import { createGradientMesh } from '../functions/illustrator/create-gradient-mesh';
import { defaultBlend } from '../functions/illustrator/default-blend';
import { defaultGradientPaint } from '../functions/illustrator/default-gradient-paint';
import { directHitTest } from '../functions/illustrator/direct-hit-test';
import {
  addAnchorAtPoint,
  convertAnchorAtPoint,
  deleteAnchorAtPoint,
  editCurvaturePath,
  findOpenEndpoint,
  nearestAnchor,
} from '../functions/illustrator/drawing';
import type { FreeTransformHandle } from '../functions/illustrator/drawing-finish';
import { duplicateArtboard } from '../functions/illustrator/duplicate-artboard';
import { defaultEffect } from '../functions/illustrator/effect-catalog';
import { freeTransformHandles } from '../functions/illustrator/free-transform-handles';
import { groupSelectionAscend } from '../functions/illustrator/group-selection-ascend';
import { hitShapeWidget } from '../functions/illustrator/hit-shape-widget';
import { magicWand } from '../functions/illustrator/magic-wand';
import { makeBlend } from '../functions/illustrator/make-blend';
import { meshPointOp } from '../functions/illustrator/mesh-point-op';
import {
  nodeBounds,
  nodeSubpaths,
  solidPaint,
  type VectorDocument,
} from '../functions/illustrator/model';
import { paintBaseColor } from '../functions/illustrator/paint-base-color';
import { pasteClipboard } from '../functions/illustrator/paste-clipboard';
import { proxyPaint } from '../functions/illustrator/proxy-paint';
import { resolveVectorCornerRadius } from '../functions/illustrator/resolve-vector-corner-radius';
import { scissorsCut } from '../functions/illustrator/scissors-cut';
import { selectionBoundsOf } from '../functions/illustrator/selection-bounds-of';
import { flattenNodes } from '../functions/illustrator/selection-flatten-nodes';
import { setGradientOnNode } from '../functions/illustrator/set-gradient-on-node';
import { setProxyPaint } from '../functions/illustrator/set-proxy-paint';
import type { ShapeWidget } from '../functions/illustrator/shape-widgets';
import { toggleAnchorRefs } from '../functions/illustrator/toggle-anchor-refs';
import type { useIllustratorFinish } from './illustrator-finish';
import { hitNode } from './illustrator-state';

/** Canvas pointer-down tool dispatch.
 * Split from IllustratorPanel.tsx (ratchet god-file split); behaviour
 * is unchanged, stages chain via ReturnType. */
export function useIllustratorPointerDown(prev: ReturnType<typeof useIllustratorFinish>) {
  const {
    doc,
    setDoc,
    tool,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    anchorSelection,
    setAnchorSelection,
    setSelectedSegment,
    view,
    setStatus,
    setSidebarTab,
    currentSymbolId,
    symbolismTool,
    symbolism,
    penSession,
    setPenSession,
    curvatureSession,
    setCurvatureSession,
    blendFirstRef,
    dragRef,
    commit,
    selected,
    selection,
    selectOnly,
    selectMany,
    applyAppearance,
    applyNode,
    toCanvas,
    livePaintClick,
    livePaintSelectClick,
    snappedPoint,
    selectionBounds,
    ToolKind,
    finishPen,
    finishCurvature,
    widthToolDown,
    editSymbol,
    editGroup,
    addText,
    addTextOnPath,
    vectorPrefs,
  } = prev;
  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = toCanvas(event);
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    if (tool === 'free-transform') {
      const bounds = selectionBounds();
      const tol = 10 / view.scale;
      const handle = bounds
        ? freeTransformHandles(bounds).find(
            (h) => Math.hypot(h.point.x - point.x, h.point.y - point.y) <= tol,
          )
        : undefined;
      const rotateCorner =
        bounds && !handle
          ? freeTransformHandles(bounds)
              .filter((h) => h.handle.length === 2)
              .find((h) => Math.hypot(h.point.x - point.x, h.point.y - point.y) <= tol * 2.2)
          : undefined;
      if (bounds && (handle || rotateCorner)) {
        dragRef.current = {
          start: point,
          startDoc: doc,
          freeTransform: {
            handle: handle
              ? handle.handle
              : (`rotate-${rotateCorner?.handle}` as FreeTransformHandle),
            ids: (selection.length ? selection : selected ? [selected] : []).map((n) => n.id),
          },
        };
        setStatus(
          handle
            ? 'Free Transform: Shift proportional · Alt from centre · Ctrl shear/distort'
            : 'Free Transform: rotate (Shift = 15° steps)',
        );
      } else {
        const hit = hitNode(doc, point);
        if (hit) {
          selectOnly(hit.id);
          setStatus('Free Transform: drag a handle (outside a corner rotates)');
        } else setStatus('Free Transform: select artwork first');
      }
    } else if (tool === 'artboard') {
      const hitBoard = [...doc.artboards]
        .reverse()
        .find(
          (b) =>
            point.x >= b.x &&
            point.x <= b.x + b.width &&
            point.y >= b.y &&
            point.y <= b.y + b.height,
        );
      if (hitBoard && event.altKey) {
        commit(
          duplicateArtboard(doc, hitBoard.id, {
            copyArtwork: true,
            offset: { x: hitBoard.width + 40, y: 0 },
          }),
        );
        setStatus(`Duplicated ${hitBoard.name} with artwork`);
      } else if (hitBoard) {
        commit({ ...doc, activeArtboardId: hitBoard.id });
        dragRef.current = { start: point, creating: `artboard-move:${hitBoard.id}`, startDoc: doc };
      } else {
        dragRef.current = { start: snappedPoint(point), creating: 'artboard-new' };
      }
    } else if (tool === 'blend') {
      const hit = hitNode(doc, point);
      if (!hit) {
        setStatus('Blend tool: click the first object');
      } else if (!blendFirstRef.current) {
        blendFirstRef.current = hit.id;
        selectOnly(hit.id);
        setStatus('Blend tool: click the second object');
      } else if (hit.id !== blendFirstRef.current) {
        const next = makeBlend(doc, [blendFirstRef.current, hit.id], defaultBlend());
        commit(next);
        const blend = next.nodes.find((n) => n.kind === 'group' && n.blend);
        if (blend) selectOnly(blend.id);
        blendFirstRef.current = null;
        setSidebarTab('effects');
        setStatus('Blend made');
      }
    } else if (tool === 'warp' || tool === 'reshape') {
      dragRef.current = { start: point, startDoc: doc };
    } else if (tool === 'puppet') {
      const hit = hitNode(doc, point);
      if (hit) {
        const bounds = nodeBounds(hit);
        const pin = {
          x: bounds.width ? (point.x - bounds.x) / bounds.width : 0.5,
          y: bounds.height ? (point.y - bounds.y) / bounds.height : 0.5,
        };
        const existing = (hit.appearance.effects ?? []).find((e) => e.kind === 'puppet-warp');
        let next: VectorDocument;
        let pinIndex: number;
        if (existing && existing.kind === 'puppet-warp') {
          pinIndex = existing.pins.length;
          next = {
            ...doc,
            nodes: doc.nodes.map((n) =>
              n.id === hit.id
                ? {
                    ...n,
                    appearance: {
                      ...n.appearance,
                      effects: (n.appearance.effects ?? []).map((e) =>
                        e.id === existing.id && e.kind === 'puppet-warp'
                          ? { ...e, pins: [...e.pins, { from: pin, to: pin }] }
                          : e,
                      ),
                    },
                  }
                : n,
            ),
          };
        } else {
          pinIndex = 0;
          const effect = defaultEffect('puppet-warp');
          if (effect.kind === 'puppet-warp') effect.pins = [{ from: pin, to: pin }];
          next = applyEffectToSelection(doc, [hit.id], effect);
        }
        selectOnly(hit.id);
        setSidebarTab('effects');
        dragRef.current = { start: point, nodeId: hit.id, startDoc: doc, puppetPin: pinIndex };
        setDoc(next);
        setStatus('Puppet pin placed — drag to warp');
      } else {
        setStatus('Puppet Warp: click artwork to place a pin');
      }
    } else if (tool === 'gradient' || tool === 'mesh') {
      const hit = hitNode(doc, point) ?? selected;
      if (!hit) {
        setStatus(
          tool === 'gradient' ? 'Gradient: click artwork, then drag' : 'Mesh: click artwork',
        );
      } else {
        selectOnly(hit.id);
        const item = hit.appearance.items.find((i) => i.kind === 'fill') ?? hit.appearance.items[0];
        const paint = item?.paint.type === 'gradient' ? item.paint : null;
        if (tool === 'gradient') {
          const base = paint ?? defaultGradientPaint();
          const withPaint = paint ? doc : setGradientOnNode(doc, hit.id, item?.id ?? null, base);
          dragRef.current = {
            start: point,
            creating: 'gradient',
            nodeId: hit.id,
            startDoc: withPaint,
          };
          setDoc(withPaint);
          setStatus('Gradient: drag to set the vector (annotator shows stops/midpoints)');
        } else if (paint?.gradientType === 'mesh' && paint.mesh) {
          const bounds = nodeBounds(hit);
          const u = bounds.width ? (point.x - bounds.x) / bounds.width : 0.5;
          const v = bounds.height ? (point.y - bounds.y) / bounds.height : 0.5;
          const nearest = paint.mesh.points
            .map((mp) => ({ mp, d: Math.hypot(mp.x - u, mp.y - v) }))
            .sort((a, b) => a.d - b.d)[0];
          if (nearest && nearest.d < 0.08) {
            dragRef.current = {
              start: point,
              creating: `mesh-point:${nearest.mp.id}`,
              nodeId: hit.id,
              startDoc: doc,
            };
            setStatus('Mesh: drag point (colour in Appearance → Gradient)');
          } else {
            const next = meshPointOp(meshPointOp(paint, { kind: 'add-row' }), { kind: 'add-col' });
            commit(setGradientOnNode(doc, hit.id, item?.id ?? null, next), 'Add mesh lines');
            setStatus('Mesh: row + column added; drag points, colour them in Appearance');
          }
        } else {
          const base = paint ?? defaultGradientPaint();
          commit(
            setGradientOnNode(doc, hit.id, item?.id ?? null, createGradientMesh(base, 2, 2)),
            'Create gradient mesh',
          );
          setStatus('Gradient mesh created (2×2); click to add lines, drag points');
        }
      }
    } else if (tool === 'eyedropper') {
      const hit = hitNode(doc, point);
      if (hit && selected && hit.id !== selected.id) {
        if (event.altKey) {
          applyNode({ ...selected, appearance: cloneAppearance(hit.appearance) });
          setStatus(`Appearance copied from ${hit.name}`);
        } else {
          const colour = paintBaseColor(proxyPaint(hit.appearance, 'fill'), doc.swatches);
          if (colour)
            applyAppearance(setProxyPaint(selected.appearance, 'fill', solidPaint(colour)));
          setStatus(colour ? `Sampled ${colour}` : 'Nothing to sample');
        }
      } else if (hit) {
        selectOnly(hit.id);
        setStatus(`Eyedropper: ${hit.name} (Alt-click artwork to apply its appearance)`);
      }
    } else if (tool === 'scissors') {
      const snapped = snappedPoint(point);
      const hit = hitNode(doc, snapped);
      const pieces = hit ? scissorsCut(hit, snapped) : null;
      if (hit && pieces) {
        commit({
          ...doc,
          nodes: [...doc.nodes.filter((n) => n.id !== hit.id), ...pieces],
        });
        selectOnly(pieces[0]?.id ?? null);
        setStatus('Cut with scissors');
      }
    } else if (tool === 'add-anchor' || tool === 'delete-anchor' || tool === 'anchor-point') {
      const snapped = snappedPoint(point);
      const tol = 12 / view.scale;
      const candidate = [...doc.nodes]
        .reverse()
        .find(
          (n) =>
            (n.kind === 'path' || n.kind === 'shape') &&
            n.visible &&
            !n.locked &&
            nearestAnchor(nodeSubpaths(n), snapped, tol * 2),
        );
      const target = candidate ?? hitNode(doc, snapped);
      if (target && (target.kind === 'path' || target.kind === 'shape')) {
        if (tool === 'anchor-point') {
          dragRef.current = { start: snapped, anchorNodeId: target.id };
        } else {
          const next =
            tool === 'add-anchor'
              ? addAnchorAtPoint(target, snapped, tol * 2)
              : deleteAnchorAtPoint(target, snapped, tol);
          if (next) {
            commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === target.id ? next : n)) });
            selectOnly(target.id);
            setStatus(tool === 'add-anchor' ? 'Anchor added' : 'Anchor deleted');
          } else setStatus('No anchor or segment there');
        }
      } else setStatus('Click a path');
    } else if (
      tool === 'smooth' ||
      tool === 'path-eraser' ||
      tool === 'join' ||
      tool === 'blob' ||
      tool === 'eraser' ||
      tool === 'knife'
    ) {
      dragRef.current = {
        start: point,
        pen: [point],
        samples: [
          {
            pressure: event.pressure || 0.5,
            tiltX: event.tiltX,
            tiltY: event.tiltY,
            rotation: event.twist,
          },
        ],
      };
    } else if (tool === 'paintbrush') {
      dragRef.current = { start: point, pen: [point], pressures: [event.pressure || 0.5] };
    } else if (tool === 'symbolism') {
      const result = applySymbolismTool(doc, symbolismTool, point, {
        ...symbolism,
        symbolId: currentSymbolId ?? undefined,
        color: '#e03131',
      });
      commit(result.document);
      if (result.setId) selectOnly(result.setId);
      setStatus(`Symbolism: ${symbolismTool}`);
    } else if (tool === 'width') {
      widthToolDown(point, event);
    } else if (tool === 'live-paint') {
      fireAndForget('live paint click', livePaintClick(point));
    } else if (tool === 'live-paint-select') {
      livePaintSelectClick(point);
    } else if (tool === 'pencil' || tool === 'shaper' || tool === 'shape-builder') {
      dragRef.current = {
        start: point,
        pen: [point],
        pressures: [event.pressure || 0.5],
        samples: [
          {
            pressure: event.pressure || 0.5,
            tiltX: event.tiltX,
            tiltY: event.tiltY,
            rotation: event.twist,
          },
        ],
      };
    } else if (tool === 'curvature') {
      const snapped = snappedPoint(point);
      if (!curvatureSession) {
        // Edit an existing path: drag a point, Alt-click removes it.
        const candidate = [...doc.nodes]
          .reverse()
          .find(
            (n) =>
              n.kind === 'path' &&
              n.visible &&
              !n.locked &&
              nearestAnchor(n.subpaths, snapped, 10 / view.scale),
          );
        if (candidate?.kind === 'path') {
          const hit = nearestAnchor(candidate.subpaths, snapped, 10 / view.scale);
          if (hit && event.altKey) {
            const next = editCurvaturePath(candidate, hit.subpathIndex, {
              action: 'remove',
              anchorIndex: hit.anchorIndex,
            });
            if (next) {
              commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === candidate.id ? next : n)) });
              setStatus('Curvature point removed');
            }
            return;
          }
          if (hit && event.detail === 2) {
            const next = editCurvaturePath(candidate, hit.subpathIndex, {
              action: 'corner',
              anchorIndex: hit.anchorIndex,
            });
            if (next)
              commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === candidate.id ? next : n)) });
            return;
          }
          if (hit) {
            dragRef.current = {
              start: snapped,
              curvatureEdit: { nodeId: candidate.id, anchorIndex: hit.anchorIndex },
            };
            selectOnly(candidate.id);
            return;
          }
        }
        setCurvatureSession({ points: [snapped], corners: [] });
      } else if (event.detail === 2) {
        const idx = curvatureSession.points.findIndex(
          (pt) => Math.hypot(pt.x - snapped.x, pt.y - snapped.y) <= 10 / view.scale,
        );
        if (idx >= 0)
          setCurvatureSession({
            ...curvatureSession,
            corners: curvatureSession.corners.includes(idx)
              ? curvatureSession.corners.filter((i) => i !== idx)
              : [...curvatureSession.corners, idx],
          });
        else finishCurvature();
      } else {
        setCurvatureSession({
          ...curvatureSession,
          points: [...curvatureSession.points, snapped],
        });
      }
    } else if (tool === 'magic-wand') {
      const hit = hitNode(doc, point);
      if (hit) {
        const ids = magicWand(doc, hit.id);
        selectMany(ids);
        setStatus(`Magic Wand: ${ids.length} selected`);
      }
    } else if (
      (tool === 'select' || tool === 'direct') &&
      selected?.kind === 'shape' &&
      hitShapeWidget(selected, point, 10 / view.scale)
    ) {
      const widget = hitShapeWidget(selected, point, 10 / view.scale) as ShapeWidget;
      dragRef.current = {
        start: point,
        startDoc: doc,
        shapeWidget: { nodeId: selected.id, widget, startNode: structuredClone(selected) },
      };
      setStatus(`Live Shape: ${widget.label}`);
    } else if (tool === 'direct') {
      const directHit = directHitTest(doc, point, 8 / view.scale);
      if (directHit) {
        const nodeIds = [directHit.ref.nodeId];
        setSelectedId(directHit.ref.nodeId);
        setSelectedIds(nodeIds);
        if (directHit.kind === 'anchor') {
          const already = anchorSelection.some(
            (r) =>
              r.nodeId === directHit.ref.nodeId &&
              r.subpath === directHit.ref.subpath &&
              r.anchor === directHit.ref.anchor,
          );
          const refs = event.shiftKey
            ? toggleAnchorRefs(anchorSelection, [directHit.ref])
            : already
              ? anchorSelection
              : [directHit.ref];
          setAnchorSelection(refs);
          setSelectedSegment(null);
          dragRef.current = {
            start: point,
            startDoc: doc,
            direct: { kind: 'anchor', ref: directHit.ref, refs },
            undoLabel: 'Move anchors',
          };
          setStatus(`Direct Selection: ${refs.length} anchor${refs.length === 1 ? '' : 's'}`);
        } else if (directHit.kind === 'segment') {
          setSelectedSegment(directHit.ref);
          setAnchorSelection([]);
          dragRef.current = {
            start: point,
            startDoc: doc,
            direct: { kind: 'segment', ref: directHit.ref, refs: [directHit.ref] },
            undoLabel: 'Move segment',
          };
          setStatus('Direct Selection: segment (drag to move, Delete removes it)');
        } else {
          setAnchorSelection([directHit.ref]);
          setSelectedSegment(null);
          dragRef.current = {
            start: point,
            startDoc: doc,
            direct: { kind: directHit.kind, ref: directHit.ref, refs: [directHit.ref] },
            undoLabel: 'Move direction handle',
          };
          setStatus('Direct Selection: direction handle (Alt breaks smooth mirroring)');
        }
      } else {
        const hit = hitNode(doc, point);
        if (hit) {
          selectOnly(hit.id);
          dragRef.current = {
            start: point,
            startDoc: doc,
            nodeId: hit.id,
            objectIds: [hit.id],
            undoLabel: 'Move object',
          };
          setStatus(`Direct Selection: ${hit.name}`);
        } else {
          if (!event.shiftKey) {
            setAnchorSelection([]);
            setSelectedSegment(null);
            selectOnly(null);
          }
          dragRef.current = { start: point, creating: 'direct-marquee' };
        }
      }
    } else if (tool === 'group-select') {
      const candidates = flattenNodes(doc)
        .filter((f) => f.selectable)
        .map((f) => ({ f, b: nodeBounds(f.node) }))
        .filter(
          ({ b }) =>
            point.x >= b.x &&
            point.x <= b.x + b.width &&
            point.y >= b.y &&
            point.y <= b.y + b.height,
        )
        .sort((a, b) => a.b.width * a.b.height - b.b.width * b.b.height);
      const deepest = candidates[0]?.f.node;
      if (deepest) {
        const id = groupSelectionAscend(doc, deepest.id, selectedId);
        selectOnly(id);
        setStatus('Group Selection: click again to ascend');
      }
    } else if (tool === 'lasso') {
      dragRef.current = { start: point, pen: [point] };
    } else if (tool === 'select') {
      const bounds = selectionBoundsOf(doc, selectedIds);
      const boundsHit = bounds ? boundingBoxHit(bounds, point, 8 / view.scale) : null;
      if (bounds && boundsHit && !event.shiftKey) {
        dragRef.current = {
          start: point,
          startDoc: doc,
          boundsDrag: { handle: boundsHit, ids: [...selectedIds], bounds },
          undoLabel:
            boundsHit === 'rotate'
              ? 'Rotate selection'
              : event.ctrlKey || event.metaKey
                ? 'Shear selection'
                : 'Resize selection',
        };
        setStatus(
          boundsHit === 'rotate'
            ? 'Rotate (Shift = 15° steps)'
            : 'Resize (Shift proportional, Alt from centre, Ctrl side = shear)',
        );
        return;
      }
      const hit = hitNode(doc, point);
      if (event.detail === 2 && hit?.kind === 'symbol') {
        editSymbol(hit.symbolId);
        return;
      }
      if (event.detail === 2 && hit?.kind === 'group') {
        editGroup(hit.id, 'contents');
        return;
      }
      if (event.shiftKey && hit) {
        setSelectedIds((ids) =>
          ids.includes(hit.id) ? ids.filter((id) => id !== hit.id) : [...ids, hit.id],
        );
        setSelectedId(hit.id);
        dragRef.current = {
          start: point,
          startDoc: doc,
          nodeId: hit.id,
          objectIds: selectedIds.includes(hit.id) ? selectedIds : [hit.id],
          undoLabel: 'Move selection',
        };
      } else if (hit && event.altKey) {
        const ids = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
        const pasted = pasteClipboard(doc, copyNodes(doc, ids), 'in-place');
        commit(pasted.document);
        selectMany(pasted.nodeIds);
        dragRef.current = {
          start: point,
          startDoc: pasted.document,
          nodeId: pasted.nodeIds[0],
          objectIds: pasted.nodeIds,
          recordUndo: false,
          undoLabel: 'Alt-drag copy',
        };
        setStatus('Alt-drag copy');
      } else if (hit) {
        const ids = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
        if (!selectedIds.includes(hit.id)) selectOnly(hit.id);
        dragRef.current = {
          start: point,
          startDoc: doc,
          nodeId: hit.id,
          objectIds: ids,
          undoLabel: ids.length > 1 ? 'Move selection' : 'Move object',
        };
      } else {
        dragRef.current = { start: point, creating: 'marquee' };
      }
    } else if (tool === 'pen') {
      const snapped = snappedPoint(point);
      if (event.detail === 2 && penSession && penSession.anchors.length > 1) {
        finishPen(false);
        return;
      }
      if (
        penSession &&
        penSession.anchors.length > 2 &&
        Math.hypot(
          snapped.x - (penSession.anchors[0]?.point.x ?? snapped.x),
          snapped.y - (penSession.anchors[0]?.point.y ?? snapped.y),
        ) <=
          8 / view.scale
      ) {
        finishPen(true);
        return;
      }
      if (event.altKey && !penSession) {
        const candidate = [...doc.nodes]
          .reverse()
          .find(
            (n) =>
              (n.kind === 'path' || n.kind === 'shape') &&
              nearestAnchor(nodeSubpaths(n), snapped, 10 / view.scale),
          );
        if (candidate) {
          const next = convertAnchorAtPoint(candidate, snapped, undefined, 10 / view.scale);
          if (next) {
            commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === candidate.id ? next : n)) });
            setStatus('Anchor converted');
          }
          return;
        }
      }
      if (!penSession) {
        const endpoint = findOpenEndpoint(doc, snapped, 8 / view.scale);
        if (endpoint) {
          setPenSession({
            anchors: [],
            continueFrom: {
              nodeId: endpoint.nodeId,
              subpathIndex: endpoint.subpathIndex,
              atStart: endpoint.atStart,
            },
          });
          setStatus('Continuing path — click to add anchors, Enter to finish');
          return;
        }
        setPenSession({ anchors: [] });
      }
      dragRef.current = { start: snapped, creating: 'pen-anchor' };
    } else if (tool === 'type-path') {
      const hit = hitNode(doc, point);
      if (hit) {
        fireAndForget(
          'prompt illustrator text',
          promptText({ title: 'Type on path text' }).then((text) => {
            if (text) void addTextOnPath(text, hit);
          }),
        );
      } else setStatus('Type on a Path: click a path or shape');
    } else if (tool === 'type-vertical') {
      const at = snappedPoint(point);
      fireAndForget(
        'prompt illustrator text',
        promptText({ title: 'Vertical type text' }).then((text) => {
          if (text) void addText(text, at, { mode: 'vertical' });
        }),
      );
    } else if (tool === 'text') {
      dragRef.current = { start: snappedPoint(point), creating: 'text-area' };
    } else {
      dragRef.current = {
        start: snappedPoint(point),
        creating: tool,
        shapeSpec: {
          kind: ToolKind[tool] ?? 'rectangle',
          sides: tool === 'star' ? 5 : 6,
          cornerRadius: resolveVectorCornerRadius(vectorPrefs),
        },
        lastPoint: point,
      };
    }
  };
  return {
    ...prev,
    onPointerDown,
  };
}
