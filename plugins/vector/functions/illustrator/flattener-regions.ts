import { nodeBounds, type VectorDocument, type VectorNode } from './model';
import type { FlattenerRegion } from './print-system';

function walkNodes(nodes: VectorNode[], visit: (node: VectorNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.kind === 'group') {
      walkNodes(node.children, visit);
      if (node.opacityMask) walkNodes(node.opacityMask.nodes, visit);
    }
  }
}

/** Flattener Preview regions (§21): objects whose transparency, blend
 * modes or masks force rasterisation when flattening, with bounds and a
 * complexity score for the mini-map list. */
export function flattenerRegions(doc: VectorDocument): FlattenerRegion[] {
  const regions: FlattenerRegion[] = [];
  walkNodes(doc.nodes, (node) => {
    const reasons: string[] = [];
    if (node.appearance.opacity < 1) reasons.push('object opacity');
    if (node.appearance.blendMode && node.appearance.blendMode !== 'normal')
      reasons.push(`blend ${node.appearance.blendMode}`);
    if (node.kind === 'group' && node.opacityMask) reasons.push('opacity mask');
    for (const item of node.appearance.items) {
      if (!item.visible) continue;
      if (item.opacity < 1) reasons.push(`${item.kind} opacity`);
      if (item.blendMode !== 'normal') reasons.push(`${item.kind} blend ${item.blendMode}`);
    }
    if (!reasons.length) return;
    const bounds = nodeBounds(node);
    const area = Math.max(1, bounds.width * bounds.height);
    regions.push({
      nodeId: node.id,
      name: node.name,
      reasons: [...new Set(reasons)],
      bounds,
      complexity: Math.min(100, reasons.length * 20 + Math.round(Math.log10(area) * 8)),
      fitZoom: Math.round((320 / Math.max(bounds.width, bounds.height, 1)) * 100) / 100,
    });
  });
  return regions.sort((a, b) => b.complexity - a.complexity);
}
