import { type ExportAsset, nodeBounds, type VectorDocument, type VectorNode } from '../model';
import { exportFilename } from './export-filename';
import { resolveExportSize } from './resolve-export-size';
import type { PlannedExport } from './web-export-types';

export function planAssetExports(
  doc: VectorDocument,
  assets: ExportAsset[],
  template = '{asset}',
  date = new Date().toISOString().slice(0, 10),
): PlannedExport[] {
  const plans: PlannedExport[] = [];
  const byId = new Map<string, VectorNode>();
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      byId.set(node.id, node);
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  for (const asset of assets) {
    const nodes = asset.nodeIds.map((id) => byId.get(id)).filter(Boolean) as VectorNode[];
    if (nodes.length === 0) continue;
    const boxes = nodes.map((node) => nodeBounds(node));
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    const width = Math.max(...boxes.map((b) => b.x + b.width)) - x;
    const height = Math.max(...boxes.map((b) => b.y + b.height)) - y;
    for (const row of asset.rows) {
      const size = resolveExportSize({ width, height }, row);
      plans.push({
        targetName: asset.name,
        kind: 'asset',
        x,
        y,
        width,
        height,
        row,
        size,
        filename: exportFilename(
          template,
          {
            asset: asset.name,
            name: asset.name,
            scale: `${row.scale}x`,
            format: row.format,
            width: size.width,
            height: size.height,
            date,
          },
          row,
        ),
        nodeIds: asset.nodeIds,
      });
    }
  }
  return plans;
}
