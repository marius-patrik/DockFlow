import {
  blendIntermediate,
  blendStepCount,
  envelopeMapPoint,
  repeatTransforms,
  spinePointAt,
} from '../containers';
import {
  applyGeometryEffect,
  subpathsBounds,
} from '../effects';
import {
  type Appearance,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../model';
import {
  applyMatrix,
  rotateMatrix,
} from '../path-ops';
import { effectiveLayerState } from '../structure';
import type {
  Context,
  EvaluatedNode,
  GroupNodeT,
} from './part-01';
import {
  evaluateCompoundShape,
  evaluateLivePaint,
  evaluateSymbol,
  mapEvaluatedGeometry,
  maskShapesOf,
  toPathNode,
  withContext,
} from './part-01';
export function evaluateEnvelope(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.envelope;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const bounds = nodeBounds({ ...node, envelope: undefined });
  const contents = evaluateNodes(doc, node.children, ctx);
  const segment = Math.max(Math.min(bounds.width, bounds.height) / (24 * (spec.fidelity / 100)), 2);
  const mapped = mapEvaluatedGeometry(
    contents,
    (point) => envelopeMapPoint(spec, bounds, point),
    segment,
  );
  // Envelope options (§14): preserveShape keeps each object rigid (moved by
  // its centroid's envelope displacement); distortPattern/distortGradient
  // off leaves those paints registered to the object instead of the warp.
  return mapped.map((entry, index) => {
    let node = entry.node;
    if (spec.preserveShape) {
      const original = contents[index]?.node;
      if (original) {
        const b = nodeBounds(original);
        const centroid = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        const moved = envelopeMapPoint(spec, bounds, centroid);
        const dx = moved.x - centroid.x;
        const dy = moved.y - centroid.y;
        node = toPathNode(
          original,
          nodeSubpaths(original).map((sp) => ({
            closed: sp.closed,
            anchors: sp.anchors.map((a) => ({
              ...a,
              point: { x: a.point.x + dx, y: a.point.y + dy },
              inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : undefined,
              outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : undefined,
            })),
          })),
          original.appearance,
        );
      }
    }
    if (!spec.distortPattern || !spec.distortGradient || !spec.distortAppearance) {
      node = {
        ...node,
        appearance: {
          ...node.appearance,
          items: node.appearance.items.map((item) => {
            if (!item.paint) return item;
            if (item.paint.type === 'pattern' && !spec.distortPattern)
              return { ...item, paint: { ...item.paint, rotation: 0, offsetX: 0, offsetY: 0 } };
            if (item.paint.type === 'gradient' && !spec.distortGradient)
              return { ...item, paint: { ...item.paint, vector: undefined } };
            return item;
          }),
          effects: spec.distortAppearance ? node.appearance.effects : undefined,
        },
      };
    }
    return { ...entry, node };
  });
}

export function evaluateBlend(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.blend;
  const [first, second] = node.children;
  if (!spec || !first || !second) return evaluateNodes(doc, node.children, ctx);
  const steps = blendStepCount(spec, first, second, doc);
  const result: EvaluatedNode[] = [];
  const centreOf = (n: VectorNode): Vec => {
    const b = nodeBounds(n);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const aCentre = centreOf(first);
  const bCentre = centreOf(second);
  const baseAngle = Math.atan2(bCentre.y - aCentre.y, bCentre.x - aCentre.x);
  for (let i = 0; i <= steps + 1; i++) {
    const t = i / (steps + 1);
    const source =
      i === 0 ? first : i === steps + 1 ? second : blendIntermediate(doc, first, second, t, spec);
    let evaluated = evaluateNodes(doc, [source], ctx);
    if (spec.spine && i > 0 && i <= steps) {
      const spine = spinePointAt(spec, first, second, t);
      const linear = {
        x: aCentre.x + (bCentre.x - aCentre.x) * t,
        y: aCentre.y + (bCentre.y - aCentre.y) * t,
      };
      const shift = { x: spine.point.x - linear.x, y: spine.point.y - linear.y };
      evaluated = mapEvaluatedGeometry(evaluated, (point) => ({
        x: point.x + shift.x,
        y: point.y + shift.y,
      }));
      if (spec.orientation === 'path') {
        const delta = ((spine.angle - baseAngle) * 180) / Math.PI;
        evaluated = mapEvaluatedGeometry(evaluated, (point) =>
          applyMatrix(rotateMatrix(delta, spine.point), point),
        );
      }
    }
    result.push(...evaluated);
  }
  return result;
}

export function evaluateRepeat(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.repeat;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const bounds = nodeBounds({ ...node, repeat: undefined });
  const source = evaluateNodes(doc, node.children, ctx);
  const result: EvaluatedNode[] = [];
  for (const matrix of repeatTransforms(spec, bounds)) {
    result.push(...mapEvaluatedGeometry(source, (point) => applyMatrix(matrix, point), 100000));
  }
  return result;
}

/**
 * Group/layer appearance (§7): fill/stroke items targeted at a group
 * or layer paint over the union of the contained artwork, above the
 * contents, in stack order. Effects are stripped here — group effects
 * already map the contents (and this overlay) together below.
 */
export function containedAppearanceOverlay(
  entries: EvaluatedNode[],
  appearance: Appearance,
  opacity: number,
  id: string,
  name: string,
  ctx: Context,
): EvaluatedNode[] {
  const items = appearance.items.filter((item) => item.visible);
  if (items.length === 0 || entries.length === 0) return [];
  const subpaths = entries.flatMap((entry) => nodeSubpaths(entry.node));
  if (subpaths.length === 0) return [];
  return [
    {
      node: {
        kind: 'path',
        id,
        name,
        subpaths,
        fillRule: 'evenodd',
        appearance: { ...appearance, items, effects: undefined, opacity },
        visible: true,
        locked: false,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    },
  ];
}

export function evaluateNodes(
  doc: VectorDocument,
  nodes: VectorNode[],
  ctx: Context,
): EvaluatedNode[] {
  const result: EvaluatedNode[] = [];
  for (const node of nodes) {
    if (!node.visible) continue;
    if (node.kind === 'group') {
      const groupCtx: Context = { ...ctx, opacity: ctx.opacity * node.appearance.opacity };
      if (node.opacityMask) {
        groupCtx.maskShapes = maskShapesOf(node.opacityMask.nodes, doc);
        groupCtx.maskInvert = node.opacityMask.invert;
        groupCtx.maskClip = node.opacityMask.clip;
      }
      let groupResult: EvaluatedNode[];
      if (node.compoundShape) {
        groupResult = evaluateCompoundShape(node, groupCtx);
      } else if (node.livePaint) {
        groupResult = evaluateLivePaint(doc, node, groupCtx);
      } else if (node.envelope) {
        groupResult = evaluateEnvelope(doc, node, groupCtx);
      } else if (node.blend) {
        groupResult = evaluateBlend(doc, node, groupCtx);
      } else if (node.repeat) {
        groupResult = evaluateRepeat(doc, node, groupCtx);
      } else if (node.clip && node.children.length > 0) {
        const clipNode = node.children[node.children.length - 1];
        const clipPolygons = (clipNode ? nodeSubpaths(clipNode) : [])
          .filter((sp) => sp.closed)
          .map((sp) => flattenSubpath(sp));
        const clippedCtx: Context = {
          ...groupCtx,
          clipPolygons: [...(ctx.clipPolygons ?? []), ...clipPolygons],
        };
        groupResult = evaluateNodes(doc, node.children.slice(0, -1), clippedCtx);
        if (node.clipAppearanceRetained) {
          if (clipNode) groupResult.push(...evaluateNodes(doc, [clipNode], groupCtx));
        }
      } else {
        groupResult = evaluateNodes(doc, node.children, groupCtx);
      }
      // Plain/clip group appearance items paint over contained artwork.
      if (!node.compoundShape && !node.livePaint && !node.envelope && !node.blend && !node.repeat) {
        groupResult.push(
          ...containedAppearanceOverlay(
            groupResult,
            node.appearance,
            groupCtx.opacity,
            `${node.id}-group-appearance`,
            `${node.name} appearance`,
            groupCtx,
          ),
        );
      }
      // Group-level live effects map the evaluated contents together.
      const groupEffects = (node.appearance.effects ?? []).filter((effect) => effect.visible);
      for (const effect of groupEffects) {
        const allSubpaths = groupResult.flatMap((entry) => nodeSubpaths(entry.node));
        const bounds = subpathsBounds(allSubpaths);
        const geometryProbe = applyGeometryEffect(allSubpaths, effect, bounds);
        if (geometryProbe) {
          groupResult = groupResult.flatMap((entry) => {
            const subpaths = nodeSubpaths(entry.node);
            const mapped = applyGeometryEffect(subpaths, effect, bounds) ?? subpaths;
            return [{ ...entry, node: toPathNode(entry.node, mapped, entry.node.appearance) }];
          });
        }
      }
      result.push(...groupResult);
      continue;
    }
    if (node.kind === 'symbol') {
      result.push(...evaluateSymbol(doc, node, ctx));
      continue;
    }
    result.push(...withContext(doc, node, ctx));
  }
  return result;
}

/** Flatten the whole document to renderable nodes (paint order). */
export function evaluateDocument(
  doc: VectorDocument,
  options: { forPrint?: boolean | undefined } = {},
): EvaluatedNode[] {
  // Layers (§13): hidden layers never render; template layers dim on
  // screen and, with non-printing layers, drop out of print/export;
  // outline layers render stroke-only in the layer colour; layer
  // appearance opacity multiplies contained artwork.
  const result: EvaluatedNode[] = [];
  const layerEntries = new Map<string, EvaluatedNode[]>();
  const layerLastIndex = new Map<string, number>();
  for (const node of doc.nodes) {
    const state = effectiveLayerState(doc, node.layerId);
    if (!state.visible) continue;
    if (options.forPrint && !state.print) continue;
    const layer = doc.layers.find((l) => l.id === node.layerId);
    const opacity =
      (layer?.appearance?.opacity ?? 1) * (state.template ? state.dimImages / 100 : 1);
    const evaluated = evaluateNodes(doc, [node], { opacity });
    if (state.outline) {
      for (const entry of evaluated) {
        result.push({
          ...entry,
          node: {
            ...entry.node,
            appearance: {
              items: [strokeItem(solidPaint(state.color), 1)],
              opacity: entry.node.appearance.opacity,
            },
          },
        });
      }
    } else {
      result.push(...evaluated);
      if (layer?.appearance && !state.outline) {
        const entries = layerEntries.get(layer.id) ?? [];
        entries.push(...evaluated);
        layerEntries.set(layer.id, entries);
        layerLastIndex.set(layer.id, result.length);
      }
    }
  }
  // Layer appearance items paint over that layer's artwork (§7),
  // inserted after the layer's last node so other layers keep order.
  const overlays = [...layerEntries.entries()]
    .map(([layerId, entries]) => {
      const layer = doc.layers.find((l) => l.id === layerId);
      if (!layer?.appearance) return null;
      const overlay = containedAppearanceOverlay(
        entries,
        layer.appearance,
        layer.appearance.opacity,
        `${layer.id}-layer-appearance`,
        `${layer.name} appearance`,
        { opacity: 1 },
      );
      return overlay.length ? { at: layerLastIndex.get(layerId) ?? result.length, overlay } : null;
    })
    .filter((entry): entry is { at: number; overlay: EvaluatedNode[] } => entry !== null)
    .sort((a, b) => b.at - a.at);
  for (const { at, overlay } of overlays) result.splice(at, 0, ...overlay);
  return result;
}

/** Expand one symbol instance to plain nodes (break link / expand). */
export function expandSymbolInstance(
  doc: VectorDocument,
  instance: Extract<VectorNode, { kind: 'symbol' }>,
): VectorNode[] {
  return evaluateSymbol(doc, instance, { opacity: 1 }).map((evaluated) => ({
    ...evaluated.node,
    id: newId(evaluated.node.kind),
  }));
}

/**
 * Expand Appearance for selected nodes: brushes, width profiles and
 * symbol instances become plain paths/groups; masks stay live.
 */
export function expandAppearance(doc: VectorDocument, ids: string[]): VectorDocument {
  const idSet = new Set(ids);
  const expandNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      if (!idSet.has(node.id)) return [{ ...node, children: node.children.flatMap(expandNode) }];
      return [
        {
          ...node,
          children: node.children.flatMap((child) => expandNode({ ...child, id: child.id })),
        },
      ];
    }
    if (!idSet.has(node.id)) return [node];
    if (node.kind === 'symbol') {
      return [
        {
          kind: 'group',
          id: newId('group'),
          name: node.name,
          children: expandSymbolInstance(doc, node),
          appearance: { items: [], opacity: 1 },
          visible: node.visible,
          locked: node.locked,
        },
      ];
    }
    const evaluated = withContext(doc, node, { opacity: 1 });
    return evaluated.map((e) => ({ ...e.node, id: newId(e.node.kind) }));
  };
  // Group children expand when the group itself is selected.
  const expandAll = (nodes: VectorNode[], force: boolean): VectorNode[] =>
    nodes.flatMap((node) => {
      if (node.kind === 'group') {
        const selected = force || idSet.has(node.id);
        if (
          selected &&
          (node.compoundShape ||
            node.envelope ||
            node.blend ||
            node.repeat ||
            (node.appearance.effects ?? []).length > 0)
        ) {
          // Envelope/blend/repeat/group effects bake to plain artwork.
          return [
            {
              kind: 'group' as const,
              id: newId('group'),
              name: node.name,
              children: evaluateNodes(doc, [node], { opacity: 1 }).map((entry) => ({
                ...entry.node,
                id: newId(entry.node.kind),
                appearance: { ...entry.node.appearance, effects: undefined },
              })),
              appearance: { items: [], opacity: 1 },
              visible: node.visible,
              locked: node.locked,
            },
          ];
        }
        return [
          {
            ...node,
            children: expandAll(node.children, selected),
          },
        ];
      }
      return force || idSet.has(node.id) ? expandNode({ ...node }) : [node];
    });
  return { ...doc, nodes: expandAll(doc.nodes, false) };
}

export type IsolationKind = 'symbol' | 'group-contents' | 'group-mask' | 'group-clip';

/**
 * Apply an isolation-mode edit back to the document it came from:
 * symbol definitions update every instance; group contents/mask/clip
 * parts slot back into their group.
 */
export function applyIsolationEdit(
  base: VectorDocument,
  kind: IsolationKind,
  id: string,
  edited: VectorNode[],
): VectorDocument {
  if (kind === 'symbol') {
    return {
      ...base,
      symbols: base.symbols.map((symbol) =>
        symbol.id === id ? { ...symbol, nodes: edited } : symbol,
      ),
    };
  }
  const mapGroup = (node: VectorNode): VectorNode => {
    if (node.kind !== 'group') return node;
    const mapped = { ...node, children: node.children.map(mapGroup) };
    if (node.id !== id) return mapped;
    if (kind === 'group-mask' && node.opacityMask) {
      return { ...mapped, opacityMask: { ...node.opacityMask, nodes: edited } };
    }
    if (kind === 'group-clip') {
      return { ...mapped, children: [...node.children.slice(0, -1), ...edited] };
    }
    const clipChild = node.children[node.children.length - 1];
    return {
      ...mapped,
      children: node.clip && clipChild ? [...edited, clipChild] : edited,
    };
  };
  return { ...base, nodes: base.nodes.map(mapGroup) };
}
