import { applyDataSet } from './apply-data-set';
import {
  type ActionStep,
  defaultAppearance,
  newId,
  nodeBounds,
  solidPaint,
  translateNode,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';

function selectedNodes(doc: VectorDocument, ids: string[]): VectorNode[] {
  return ids.length > 0 ? doc.nodes.filter((n) => ids.includes(n.id)) : doc.nodes;
}

/** Execute one action step; returns the document + any stop message. */
export function runActionStep(
  doc: VectorDocument,
  step: ActionStep,
  selection: string[],
): { document: VectorDocument; selection: string[]; stopped?: string; log: string } {
  if (step.type === 'stop')
    return {
      document: doc,
      selection,
      stopped: step.message ?? 'Stop',
      log: `stop: ${step.message ?? ''}`,
    };
  if (step.type === 'conditional') {
    const holds =
      step.condition === 'has-selection'
        ? selection.length > 0
        : step.condition === 'no-selection'
          ? selection.length === 0
          : step.condition === 'has-text'
            ? doc.nodes.some((n) => n.kind === 'text')
            : doc.nodes.length > 0;
    if (!holds) return { document: doc, selection, log: `conditional ${step.condition}: skipped` };
  }
  const op = step.op ?? '';
  const num = (key: string, fallback: number) =>
    typeof step.params?.[key] === 'number' ? (step.params[key] as number) : fallback;
  const targets = selectedNodes(doc, selection);
  const targetIds = new Set(targets.map((n) => n.id));
  const replace = (fn: (node: VectorNode) => VectorNode | null): VectorDocument => ({
    ...doc,
    nodes: doc.nodes.flatMap((node) => {
      if (!targetIds.has(node.id)) return [node];
      const next = fn(node);
      return next ? [next] : [];
    }),
  });
  switch (op) {
    case 'select-all':
      return { document: doc, selection: doc.nodes.map((n) => n.id), log: 'select-all' };
    case 'deselect':
      return { document: doc, selection: [], log: 'deselect' };
    case 'move': {
      const dx = num('dx', 10);
      const dy = num('dy', 0);
      return {
        document: replace((n) => translateNode(n, dx, dy)),
        selection,
        log: `move ${dx},${dy}`,
      };
    }
    case 'duplicate': {
      const copies = targets.map((n) => ({
        ...translateNode(n, num('dx', 16), num('dy', 16)),
        id: newId('copy'),
        name: `${n.name} copy`,
      }));
      return {
        document: { ...doc, nodes: [...doc.nodes, ...copies] },
        selection: copies.map((c) => c.id),
        log: `duplicate ${copies.length}`,
      };
    }
    case 'delete':
      return { document: replace(() => null), selection: [], log: `delete ${targets.length}` };
    case 'recolor-fill': {
      const color = String(step.params?.color ?? '#e03131');
      return {
        document: replace((n) => ({
          ...n,
          appearance: {
            ...n.appearance,
            items: n.appearance.items.map((item) =>
              item.kind === 'fill' ? { ...item, paint: solidPaint(color) } : item,
            ),
          },
        })),
        selection,
        log: `recolor-fill ${color}`,
      };
    }
    case 'set-opacity': {
      const opacity = Math.max(0, Math.min(1, num('opacity', 0.5)));
      return {
        document: replace((n) => ({ ...n, appearance: { ...n.appearance, opacity } })),
        selection,
        log: `set-opacity ${opacity}`,
      };
    }
    case 'scale':
    case 'rotate': {
      const factor = num('factor', 1.1);
      const angle = (num('angle', 15) * Math.PI) / 180;
      const bounds = targets.map((n) => nodeBounds(n));
      const cx = bounds.length
        ? (Math.min(...bounds.map((b) => b.x)) + Math.max(...bounds.map((b) => b.x + b.width))) / 2
        : 0;
      const cy = bounds.length
        ? (Math.min(...bounds.map((b) => b.y)) + Math.max(...bounds.map((b) => b.y + b.height))) / 2
        : 0;
      const mapPoint = (p: Vec): Vec =>
        op === 'scale'
          ? { x: cx + (p.x - cx) * factor, y: cy + (p.y - cy) * factor }
          : {
              x: cx + (p.x - cx) * Math.cos(angle) - (p.y - cy) * Math.sin(angle),
              y: cy + (p.x - cx) * Math.sin(angle) + (p.y - cy) * Math.cos(angle),
            };
      return {
        document: replace((n) => {
          if (n.kind === 'path')
            return {
              ...n,
              subpaths: n.subpaths.map((sp) => ({
                closed: sp.closed,
                anchors: sp.anchors.map((a) => ({
                  point: mapPoint(a.point),
                  inHandle: a.inHandle ? mapPoint(a.inHandle) : undefined,
                  outHandle: a.outHandle ? mapPoint(a.outHandle) : undefined,
                  smooth: a.smooth,
                })),
              })),
            };
          if (n.kind === 'group') return n;
          const b = nodeBounds(n);
          const tl = mapPoint({ x: b.x, y: b.y });
          const br = mapPoint({ x: b.x + b.width, y: b.y + b.height });
          return {
            ...n,
            x: Math.min(tl.x, br.x),
            y: Math.min(tl.y, br.y),
            ...(n.kind === 'shape' || n.kind === 'image' || n.kind === 'symbol'
              ? { width: Math.abs(br.x - tl.x), height: Math.abs(br.y - tl.y) }
              : {}),
          } as VectorNode;
        }),
        selection,
        log: op === 'scale' ? `scale ${factor}` : `rotate ${num('angle', 15)}`,
      };
    }
    case 'align-left':
    case 'align-center':
    case 'align-right':
    case 'align-top':
    case 'align-middle':
    case 'align-bottom': {
      if (targets.length === 0) return { document: doc, selection, log: `${op}: nothing selected` };
      const bounds = targets.map((n) => nodeBounds(n));
      const minX = Math.min(...bounds.map((b) => b.x));
      const maxX = Math.max(...bounds.map((b) => b.x + b.width));
      const minY = Math.min(...bounds.map((b) => b.y));
      const maxY = Math.max(...bounds.map((b) => b.y + b.height));
      return {
        document: replace((n) => {
          const b = nodeBounds(n);
          const dx =
            op === 'align-left'
              ? minX - b.x
              : op === 'align-right'
                ? maxX - (b.x + b.width)
                : op === 'align-center'
                  ? (minX + maxX) / 2 - (b.x + b.width / 2)
                  : 0;
          const dy =
            op === 'align-top'
              ? minY - b.y
              : op === 'align-bottom'
                ? maxY - (b.y + b.height)
                : op === 'align-middle'
                  ? (minY + maxY) / 2 - (b.y + b.height / 2)
                  : 0;
          return translateNode(n, dx, dy);
        }),
        selection,
        log: op,
      };
    }
    case 'group': {
      if (targets.length === 0) return { document: doc, selection, log: 'group: nothing selected' };
      const appearance = defaultAppearance();
      appearance.items = [];
      const group: VectorNode = {
        kind: 'group',
        id: newId('group'),
        name: 'Group',
        children: targets,
        appearance,
        visible: true,
        locked: false,
      };
      return {
        document: { ...doc, nodes: [...doc.nodes.filter((n) => !targetIds.has(n.id)), group] },
        selection: [group.id],
        log: `group ${targets.length}`,
      };
    }
    case 'ungroup': {
      const children = targets.flatMap((n) => (n.kind === 'group' ? n.children : [n]));
      return {
        document: {
          ...doc,
          nodes: [...doc.nodes.filter((n) => !targetIds.has(n.id)), ...children],
        },
        selection: children.map((c) => c.id),
        log: `ungroup ${children.length}`,
      };
    }
    case 'apply-data-set': {
      const name = String(step.params?.name ?? '');
      const set = doc.dataSets.find((d) => d.name === name) ?? doc.dataSets[0];
      if (!set) return { document: doc, selection, log: 'apply-data-set: none' };
      return { document: applyDataSet(doc, set), selection, log: `apply-data-set ${set.name}` };
    }
    case 'expand-graph': {
      // Ungroup graph artwork to plain editable objects (spec removed).
      const graphIds = new Set(doc.graphs.map((g) => g.nodeId));
      const nodes = doc.nodes.flatMap((n) =>
        graphIds.has(n.id) && n.kind === 'group' ? n.children : [n],
      );
      return { document: { ...doc, nodes, graphs: [] }, selection, log: 'expand-graph' };
    }
    default:
      return { document: doc, selection, log: `unknown op ${op}` };
  }
}
