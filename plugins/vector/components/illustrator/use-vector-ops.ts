import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { useRef } from 'react';
import { cloneAppearance } from '../../functions/illustrator/clone-appearance';
import {
  defaultAppearance,
  fillItem,
  flattenSubpath,
  newId,
  nodeSubpaths,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '../../functions/illustrator/model';
import { paintBaseColor } from '../../functions/illustrator/paint-base-color';
import type { PathfinderOptions } from '../../functions/illustrator/path-operations';
import type { Matrix } from '../../functions/illustrator/path-ops';
import { proxyPaint } from '../../functions/illustrator/proxy-paint';
import { transformNode } from '../../functions/illustrator/transform-node';
import type { VectorClient } from '../vector-host/vector-host-types';

export type PathfinderOp =
  | 'unite'
  | 'minusFront'
  | 'minusBack'
  | 'intersect'
  | 'exclude'
  | 'divide'
  | 'trim'
  | 'merge'
  | 'crop'
  | 'outline';

interface VectorOpsContext {
  doc: VectorDocument;
  commit: (next: VectorDocument) => void;
  selection: VectorNode[];
  selected: VectorNode | null;
  setSelectedIds: (ids: string[]) => void;
  setSelectedId: (id: string | null) => void;
  setStatus: (status: string) => void;
  client: VectorClient;
}

/** Selection path/transform operations for the Vector panel (slice 3). */
export function useVectorOps(ctx: VectorOpsContext) {
  const { doc, commit, selection, selected, setSelectedIds, setSelectedId, setStatus, client } =
    ctx;
  const lastTransformRef = useRef<{
    label: string;
    matrix: (nodes: VectorNode[]) => Matrix;
  } | null>(null);
  const applyToSelection = (
    label: string,
    fn: (nodes: VectorNode[]) => VectorNode[],
    record?: (nodes: VectorNode[]) => Matrix,
  ) => {
    const nodes = selection.length ? selection : selected ? [selected] : [];
    if (nodes.length === 0) {
      setStatus(`${label}: select artwork first`);
      return;
    }
    const ids = new Set(nodes.map((n) => n.id));
    const result = fn(nodes);
    commit({ ...doc, nodes: [...doc.nodes.filter((n) => !ids.has(n.id)), ...result] });
    setSelectedIds(result.map((n) => n.id));
    setSelectedId(result[result.length - 1]?.id ?? null);
    if (record) lastTransformRef.current = { label, matrix: record };
    setStatus(label);
  };
  const transformSelection = (label: string, matrix: (nodes: VectorNode[]) => Matrix) =>
    applyToSelection(label, (nodes) => nodes.map((n) => transformNode(n, matrix(nodes))), matrix);
  const promptNumber = async (label: string, fallback: number): Promise<number | null> => {
    const raw = await promptText({
      title: label,
      initialValue: String(fallback),
      inputMode: 'decimal',
    });
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  };
  const pathfinderOp = async (op: PathfinderOp, options?: PathfinderOptions) => {
    const operands = (selection.length >= 2 ? selection : doc.nodes).filter((n) =>
      nodeSubpaths(n).some((sp) => sp.closed),
    );
    if (operands.length < 2) {
      setStatus('Pathfinder needs two closed shapes (Shift-click to select)');
      return;
    }
    const rings = (node: VectorNode) =>
      nodeSubpaths(node)
        .filter((sp) => sp.closed)
        .map((sp) => flattenSubpath(sp).map((pt) => [pt.x, pt.y] as [number, number]));
    try {
      const result = await client.illustrator.pathfinder.mutate({
        op,
        operands: operands.map(rings),
        groupKeys: operands.map(
          (n) => paintBaseColor(proxyPaint(n.appearance, 'fill'), doc.swatches) ?? n.id,
        ),
        options,
        painted: operands.map(
          (n) => proxyPaint(n.appearance, op === 'outline' ? 'stroke' : 'fill').type !== 'none',
        ),
      });
      const ids = new Set(operands.map((n) => n.id));
      const pieces: VectorNode[] = result.pieces.map((piece, i) => ({
        kind: 'path',
        id: newId(),
        name: `${op} ${i + 1}`,
        subpaths: piece.subpaths,
        fillRule: 'evenodd',
        appearance:
          op === 'outline'
            ? {
                items: [
                  strokeItem(
                    solidPaint(
                      paintBaseColor(
                        proxyPaint(
                          operands[piece.operand]?.appearance ?? defaultAppearance(),
                          'fill',
                        ),
                        doc.swatches,
                      ) ?? '#1c1c1e',
                    ),
                  ),
                ],
                opacity: 1,
              }
            : cloneAppearance(operands[piece.operand]?.appearance ?? defaultAppearance()),
        visible: true,
        locked: false,
      }));
      commit({ ...doc, nodes: [...doc.nodes.filter((n) => !ids.has(n.id)), ...pieces] });
      setSelectedIds(pieces.map((n) => n.id));
      setSelectedId(pieces[pieces.length - 1]?.id ?? null);
      setStatus(`Pathfinder ${op} via Clipper2 (${pieces.length} pieces)`);
    } catch {
      setStatus('Pathfinder needs sign-in (server Clipper2)');
    }
  };
  const offsetSelection = async () => {
    const delta = await promptNumber('Offset path by (pt, negative = inset)', 10);
    if (delta === null) return;
    const nodes = selection.length ? selection : selected ? [selected] : [];
    if (!nodes.length) return;
    try {
      const pieces: VectorNode[] = [];
      for (const node of nodes) {
        const rings = nodeSubpaths(node)
          .filter((sp) => sp.closed)
          .map((sp) => flattenSubpath(sp).map((pt) => [pt.x, pt.y] as [number, number]));
        const result = await client.illustrator.offset.mutate({
          rings,
          delta,
          join: 'round',
          miterLimit: 4,
        });
        pieces.push({
          kind: 'path',
          id: newId(),
          name: `${node.name} offset`,
          subpaths: result.subpaths,
          fillRule: 'evenodd',
          appearance: cloneAppearance(node.appearance),
          visible: true,
          locked: false,
        });
      }
      commit({ ...doc, nodes: [...doc.nodes, ...pieces] });
      setSelectedIds(pieces.map((n) => n.id));
      setStatus(`Offset path ${delta}pt`);
    } catch {
      setStatus('Offset needs sign-in (server Clipper2)');
    }
  };
  const outlineStrokeSelection = async () => {
    const nodes = selection.length ? selection : selected ? [selected] : [];
    if (!nodes.length) return;
    try {
      const pieces: VectorNode[] = [];
      for (const node of nodes) {
        const stroke = node.appearance.items.find((i) => i.kind === 'stroke' && i.visible);
        const style = stroke?.stroke;
        const lines = nodeSubpaths(node).map((sp) => ({
          points: flattenSubpath(sp).map((pt) => [pt.x, pt.y] as [number, number]),
          closed: sp.closed,
        }));
        const result = await client.illustrator.outlineStroke.mutate({
          lines,
          weight: style?.weight ?? 1.5,
          cap: style?.cap ?? 'butt',
          join: style?.join ?? 'miter',
          miterLimit: style?.miterLimit ?? 4,
        });
        pieces.push({
          kind: 'path',
          id: newId(),
          name: `${node.name} outline`,
          subpaths: result.subpaths,
          fillRule: 'evenodd',
          appearance: {
            items: [fillItem(stroke ? stroke.paint : solidPaint('#1c1c1e'))],
            opacity: node.appearance.opacity,
          },
          visible: true,
          locked: false,
        });
      }
      const ids = new Set(nodes.map((n) => n.id));
      commit({ ...doc, nodes: [...doc.nodes.filter((n) => !ids.has(n.id)), ...pieces] });
      setSelectedIds(pieces.map((n) => n.id));
      setStatus('Outline stroke');
    } catch {
      setStatus('Outline stroke needs sign-in (server Clipper2)');
    }
  };
  return {
    applyToSelection,
    transformSelection,
    promptNumber,
    pathfinderOp,
    offsetSelection,
    outlineStrokeSelection,
    lastTransformRef,
  };
}
