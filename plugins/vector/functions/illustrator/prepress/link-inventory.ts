import type { VectorDocument } from '../model';
import type { LinkEntry } from './prepress-types';
import { walk } from './walk';

/** Placed-image link inventory (§15/§21): every image node with its link
 * path, health, embedded state and effective ppi at placed size. */
export function linkInventory(doc: VectorDocument): LinkEntry[] {
  const links: LinkEntry[] = [];
  walk(doc.nodes, (node) => {
    if (node.kind !== 'image') return;
    const ppiX = node.width > 0 ? node.naturalWidth / (node.width / 72) : 0;
    const ppiY = node.height > 0 ? node.naturalHeight / (node.height / 72) : 0;
    links.push({
      nodeId: node.id,
      name: node.name,
      path: node.linkPath ?? '',
      status: node.embedded ? 'embedded' : (node.linkStatus ?? 'ok'),
      embedded: node.embedded,
      format: node.format,
      colorSpace: node.colorSpace,
      naturalWidth: node.naturalWidth,
      naturalHeight: node.naturalHeight,
      placedWidth: node.width,
      placedHeight: node.height,
      effectivePpi: Math.round(Math.min(ppiX, ppiY) * 10) / 10,
    });
  });
  return links;
}
