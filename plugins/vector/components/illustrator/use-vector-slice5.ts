import {
  distanceAtPosition,
  nearestPathPosition,
  setWidthPoints,
} from '../../functions/illustrator/brushes';
import { applyIsolationEdit, type IsolationKind } from '../../functions/illustrator/evaluate';
import { fitAnchors } from '../../functions/illustrator/fit-anchors';
import {
  defaultStrokeStyle,
  newId,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../../functions/illustrator/model';
import { placeSymbolInstance } from '../../functions/illustrator/place-symbol-instance';
import { simplifyPolyline } from '../../functions/illustrator/simplify-polyline';

export interface IsolationState {
  label: string;
  returnDoc: VectorDocument;
  kind: IsolationKind;
  id: string;
}

interface Slice5Context {
  doc: VectorDocument;
  docRef: { current: VectorDocument };
  commit: (next: VectorDocument) => void;
  setDoc: (next: VectorDocument) => void;
  selection: VectorNode[];
  selectOnly: (id: string | null) => void;
  setStatus: (status: string) => void;
  addNode: (node: VectorNode) => void;
  hitNode: (doc: VectorDocument, point: Vec) => VectorNode | null;
  viewScale: number;
  currentBrushId: string | null;
  isolation: IsolationState | null;
  setIsolation: (state: IsolationState | null) => void;
  dragRef: {
    current: {
      start: Vec;
      widthPoint?: { nodeId: string; position: number } | undefined;
    } | null;
  };
}

/**
 * Slice-5 panel tools (parity §11/§12/§16): paintbrush finish, width
 * tool, isolation editing for symbols/groups/masks, symbol placement.
 * Geometry and document edits live in the pure illustrator lib.
 */
export function useVectorSlice5(ctx: Slice5Context) {
  const {
    doc,
    docRef,
    commit,
    setDoc,
    selection,
    selectOnly,
    setStatus,
    addNode,
    hitNode,
    viewScale,
    currentBrushId,
    isolation,
    setIsolation,
    dragRef,
  } = ctx;

  const finishPaintbrush = (points: Vec[], pressures: number[]) => {
    const simplified = simplifyPolyline(points, 1.5 / viewScale);
    const brush = doc.brushes.find((b) => b.id === currentBrushId);
    addNode({
      kind: 'path',
      id: newId(),
      name: brush ? `${brush.name} stroke` : 'Brush stroke',
      subpaths: [{ closed: false, anchors: fitAnchors(simplified, false) }],
      appearance: {
        items: [
          {
            ...strokeItem(solidPaint('#1c1c1e'), 2),
            brushId: currentBrushId ?? undefined,
            stroke: {
              ...defaultStrokeStyle(2),
              cap: 'round' as const,
              join: 'round' as const,
              pressureSamples: pressures,
            },
          },
        ],
        opacity: 1,
      },
      visible: true,
      locked: false,
    });
    setStatus(brush ? `Painted with ${brush.name}` : 'Painted');
  };

  const widthToolDown = (point: Vec, event: { altKey: boolean; shiftKey: boolean }) => {
    const target =
      selection.find((n) => n.kind === 'path' || n.kind === 'shape') ?? hitNode(doc, point);
    if (!target) {
      setStatus('Width tool: select a path first');
      return;
    }
    selectOnly(target.id);
    const best = nearestPathPosition(target, point);
    if (!best) return;
    const points =
      target.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.widthPoints ?? [];
    const nearest = points.reduce<{ position: number; delta: number } | null>((acc, wp) => {
      const delta = Math.abs(wp.position - best.t);
      return !acc || delta < acc.delta ? { position: wp.position, delta } : acc;
    }, null);
    if (event.altKey && nearest && nearest.delta < 0.08) {
      commit(
        setWidthPoints(
          doc,
          target.id,
          points.filter((wp) => wp.position !== nearest.position),
        ),
      );
      setStatus('Width point deleted');
      return;
    }
    if (event.shiftKey && nearest) {
      const source = points.find((wp) => wp.position === nearest.position);
      if (source) {
        commit(
          setWidthPoints(doc, target.id, [
            ...points,
            { ...source, position: Math.min(1, source.position + 0.08) },
          ]),
        );
        setStatus('Width point copied');
      }
      return;
    }
    const width = Math.max(0.5, best.distance * 2);
    const existing = nearest && nearest.delta < 0.04 ? nearest.position : null;
    const position = existing ?? best.t;
    commit(
      setWidthPoints(
        doc,
        target.id,
        existing !== null
          ? points.map((wp) => (wp.position === existing ? { ...wp, width } : wp))
          : [...points, { position, width }],
      ),
    );
    dragRef.current = { start: point, widthPoint: { nodeId: target.id, position } };
    setStatus(`Width point ${Math.round(width)}pt — drag to adjust, Alt-drag asymmetric`);
  };

  const widthToolDrag = (point: Vec, asymmetric: boolean) => {
    const drag = dragRef.current;
    if (!drag?.widthPoint) return;
    const target = docRef.current.nodes.find((n) => n.id === drag.widthPoint?.nodeId);
    if (!target) return;
    const distance = distanceAtPosition(target, point, drag.widthPoint.position);
    if (!Number.isFinite(distance)) return;
    const width = Math.max(0.5, distance * 2);
    const points =
      target.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.widthPoints ?? [];
    setDoc(
      setWidthPoints(
        docRef.current,
        target.id,
        points.map((wp) =>
          wp.position === drag.widthPoint?.position
            ? asymmetric
              ? {
                  ...wp,
                  leftWidth: width / 2,
                  rightWidth: wp.rightWidth ?? wp.width / 2,
                  width: width / 2 + (wp.rightWidth ?? wp.width / 2),
                }
              : { ...wp, width, leftWidth: undefined, rightWidth: undefined }
            : wp,
        ),
      ),
    );
  };

  const enterIsolation = (label: string, kind: IsolationKind, id: string, nodes: VectorNode[]) => {
    setIsolation({ label, returnDoc: doc, kind, id });
    setDoc({ ...doc, nodes: structuredClone(nodes) });
    selectOnly(null);
    setStatus(`Isolation: ${label} — Esc or Done to exit, instances update`);
  };

  const exitIsolation = () => {
    if (!isolation) return;
    const next = applyIsolationEdit(isolation.returnDoc, isolation.kind, isolation.id, doc.nodes);
    setIsolation(null);
    commit(next);
    selectOnly(null);
    setStatus('Exited isolation — all instances updated');
  };

  const editSymbol = (symbolId: string) => {
    const symbol = doc.symbols.find((s) => s.id === symbolId);
    if (symbol) enterIsolation(`Symbol: ${symbol.name}`, 'symbol', symbolId, symbol.nodes);
  };

  const editGroup = (groupId: string, part: 'contents' | 'mask' | 'clip') => {
    const find = (nodes: VectorNode[]): VectorNode | undefined => {
      for (const node of nodes) {
        if (node.id === groupId) return node;
        if (node.kind === 'group') {
          const found = find(node.children);
          if (found) return found;
        }
      }
      return undefined;
    };
    const group = find(doc.nodes);
    if (!group || group.kind !== 'group') return;
    if (part === 'mask' && group.opacityMask) {
      enterIsolation('Opacity mask', 'group-mask', groupId, group.opacityMask.nodes);
    } else if (part === 'clip') {
      const clipChild = group.children[group.children.length - 1];
      if (!clipChild) return;
      enterIsolation('Clipping path', 'group-clip', groupId, [clipChild]);
    } else {
      enterIsolation(
        group.clip ? 'Clipped contents' : group.name,
        'group-contents',
        groupId,
        group.clip ? group.children.slice(0, -1) : group.children,
      );
    }
  };

  const placeSymbol = (symbolId: string) => {
    const board = doc.artboards[0];
    const result = placeSymbolInstance(doc, symbolId, {
      x: board ? board.x + board.width / 2 : 200,
      y: board ? board.y + board.height / 2 : 200,
    });
    commit(result.document);
    selectOnly(result.instanceId);
    setStatus('Symbol instance placed');
  };

  return {
    finishPaintbrush,
    widthToolDown,
    widthToolDrag,
    exitIsolation,
    editSymbol,
    editGroup,
    placeSymbol,
  };
}
