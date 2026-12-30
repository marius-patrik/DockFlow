import { fitGroups } from './fit-groups';
import { GAP_CROSS, GAP_MAIN, GROUP_HEADER, GROUP_PADDING } from './layout-constants';
import type { DiagramNode, VisualModel } from './types';

export function layoutModel(model: VisualModel, positioned: Set<string>): void {
  const leaves = model.nodes.filter((node) => node.shape !== 'group');
  if (leaves.length === 0) return;
  const positionedLeaves = leaves.filter((node) => positioned.has(node.id)).length;
  if (positionedLeaves >= Math.ceil(leaves.length / 2) && positionedLeaves > 0) {
    // Mostly saved layout: keep it, cascade newcomers below the bounding box.
    let maxY = 0;
    let minX = Number.POSITIVE_INFINITY;
    for (const node of model.nodes) {
      if (!positioned.has(node.id)) continue;
      maxY = Math.max(maxY, node.y + node.height);
      minX = Math.min(minX, node.x);
    }
    let cursorX = Number.isFinite(minX) ? minX : 0;
    for (const node of model.nodes) {
      if (positioned.has(node.id)) continue;
      node.x = cursorX;
      node.y = maxY + GAP_MAIN;
      cursorX += node.width + GAP_CROSS;
    }
    fitGroups(model);
    return;
  }
  layoutContainer(model, null);
}

function childrenOf(model: VisualModel, parentId: string | null): DiagramNode[] {
  const ids = new Set(model.nodes.map((node) => node.id));
  return model.nodes.filter((node) => {
    const parent = node.parentId && ids.has(node.parentId) ? node.parentId : null;
    return parent === parentId;
  });
}

/** Lay out direct children of a container; returns the content size. */
function layoutContainer(
  model: VisualModel,
  parentId: string | null,
): { width: number; height: number } {
  const children = childrenOf(model, parentId);
  if (children.length === 0) return { width: 0, height: 0 };
  for (const child of children) {
    if (child.shape === 'group') {
      const inner = layoutContainer(model, child.id);
      child.width = Math.max(240, inner.width + GROUP_PADDING * 2);
      child.height = Math.max(160, inner.height + GROUP_PADDING * 2 + GROUP_HEADER);
    }
  }

  const childIds = new Set(children.map((child) => child.id));
  const ancestorInContainer = (id: string): string | null => {
    let current: DiagramNode | undefined = model.nodes.find((node) => node.id === id);
    while (current) {
      if (childIds.has(current.id)) return current.id;
      current = current.parentId
        ? model.nodes.find((node) => node.id === current?.parentId)
        : undefined;
    }
    return null;
  };
  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>(children.map((child) => [child.id, 0]));
  for (const edge of model.edges) {
    const source = ancestorInContainer(edge.source);
    const target = ancestorInContainer(edge.target);
    if (!source || !target || source === target) continue;
    const list = outgoing.get(source) ?? [];
    if (!list.includes(target)) {
      list.push(target);
      outgoing.set(source, list);
      indegree.set(target, (indegree.get(target) ?? 0) + 1);
    }
  }
  // Longest-path layering (cycle-safe: bounded relaxation passes).
  const layer = new Map<string, number>(children.map((child) => [child.id, 0]));
  for (let pass = 0; pass < children.length; pass += 1) {
    let changed = false;
    for (const [source, targets] of outgoing) {
      for (const target of targets) {
        const next = (layer.get(source) ?? 0) + 1;
        if (next > (layer.get(target) ?? 0) && next <= children.length) {
          layer.set(target, next);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  // Nodes in cycles with no entry point keep layer 0 via relaxation bound;
  // pull pure-cycle members apart by appearance order if all share a layer.
  const layers = new Map<number, DiagramNode[]>();
  for (const child of children) {
    const key = layer.get(child.id) ?? 0;
    const list = layers.get(key) ?? [];
    list.push(child);
    layers.set(key, list);
  }
  const horizontal = model.direction === 'LR' || model.direction === 'RL';
  const reverse = model.direction === 'RL' || model.direction === 'BT';
  const sortedLayers = [...layers.entries()].sort((a, b) => a[0] - b[0]);
  const layerMainSize = sortedLayers.map(([, nodes]) =>
    Math.max(...nodes.map((node) => (horizontal ? node.width : node.height))),
  );
  const layerCrossSize = sortedLayers.map(
    ([, nodes]) =>
      nodes.reduce((sum, node) => sum + (horizontal ? node.height : node.width), 0) +
      GAP_CROSS * (nodes.length - 1),
  );
  const totalMain =
    layerMainSize.reduce((sum, size) => sum + size, 0) + GAP_MAIN * (sortedLayers.length - 1);
  const totalCross = Math.max(...layerCrossSize, 0);

  let mainCursor = 0;
  sortedLayers.forEach(([, nodes], layerIndex) => {
    let crossCursor = (totalCross - (layerCrossSize[layerIndex] ?? 0)) / 2;
    for (const node of nodes) {
      const main = reverse
        ? totalMain - mainCursor - (horizontal ? node.width : node.height)
        : mainCursor;
      const cross =
        crossCursor +
        ((horizontal ? node.height : node.width) - (horizontal ? node.height : node.width)) / 2;
      if (horizontal) {
        node.x = main;
        node.y = cross;
      } else {
        node.x = cross;
        node.y = main;
      }
      crossCursor += (horizontal ? node.height : node.width) + GAP_CROSS;
    }
    mainCursor += (layerMainSize[layerIndex] ?? 0) + GAP_MAIN;
  });

  if (parentId !== null) {
    for (const child of children) {
      child.x += GROUP_PADDING;
      child.y += GROUP_PADDING + GROUP_HEADER;
    }
  }
  return {
    width: horizontal ? totalMain : totalCross,
    height: horizontal ? totalCross : totalMain,
  };
}
