import { nodeBounds, type Vec, type VectorDocument } from './model';
import { paintBaseColor } from './paint-base-color';
import { UNIT_TO_PT } from './perspective';
import type { InfoReadout } from './view-system';

export function infoReadout(
  doc: VectorDocument,
  cursor: Vec | null,
  selectedIds: string[],
): InfoReadout {
  const unit = doc.viewPrefs.rulerUnit;
  const ptPerUnit = UNIT_TO_PT[unit] ?? 1;
  const fmt = (pt: number): string => `${Math.round((pt / ptPerUnit) * 100) / 100} ${unit}`;
  const selected = doc.nodes.filter((n) => selectedIds.includes(n.id));
  let selectionBounds: InfoReadout['selectionBounds'] = null;
  if (selected.length > 0) {
    const bounds = selected.map((n) => nodeBounds(n));
    const minX = Math.min(...bounds.map((b) => b.x));
    const minY = Math.min(...bounds.map((b) => b.y));
    selectionBounds = {
      x: minX,
      y: minY,
      width: Math.max(...bounds.map((b) => b.x + b.width)) - minX,
      height: Math.max(...bounds.map((b) => b.y + b.height)) - minY,
    };
  }
  let colourUnderCursor: string | null = null;
  let colourNodeName: string | null = null;
  if (cursor) {
    for (let i = doc.nodes.length - 1; i >= 0; i--) {
      const node = doc.nodes[i];
      if (node === undefined) continue;
      if (!node.visible) continue;
      const b = nodeBounds(node);
      if (
        cursor.x >= b.x &&
        cursor.x <= b.x + b.width &&
        cursor.y >= b.y &&
        cursor.y <= b.y + b.height
      ) {
        const fill = node.appearance.items.find((item) => item.kind === 'fill' && item.visible);
        colourUnderCursor = fill ? paintBaseColor(fill.paint, doc.swatches) : null;
        colourNodeName = node.name;
        break;
      }
    }
  }
  return {
    cursor,
    cursorLabel: cursor ? `X ${fmt(cursor.x)} · Y ${fmt(cursor.y)}` : 'X — · Y —',
    selectionBounds,
    selectionLabel: selectionBounds
      ? `W ${fmt(selectionBounds.width)} · H ${fmt(selectionBounds.height)}`
      : 'No selection',
    colourUnderCursor,
    colourNodeName,
  };
}
