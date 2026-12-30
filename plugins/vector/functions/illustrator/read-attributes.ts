import type { VectorDocument } from './model';
import type { ObjectAttributes } from './print-system';
import { findNode } from './print-system-find-node';

/** Attributes panel readout for one object (§21): overprint rows,
 * knockout flags, hyperlink / image-map URL. */
export function readAttributes(doc: VectorDocument, nodeId: string): ObjectAttributes | null {
  const node = findNode(doc.nodes, nodeId);
  if (!node) return null;
  const hyperlink = 'hyperlink' in node ? (node.hyperlink ?? '') : '';
  return {
    nodeId: node.id,
    name: node.name,
    kind: node.kind,
    items: node.appearance.items.map((item) => ({
      id: item.id,
      kind: item.kind,
      overprint: item.overprint === true,
    })),
    knockout: node.appearance.knockout === true,
    knockoutGroup: node.appearance.knockoutGroup === true,
    hyperlink,
    imageMap: hyperlink.length > 0,
  };
}
