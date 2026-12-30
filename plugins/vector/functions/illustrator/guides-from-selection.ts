import { type GuideDef, newId, nodeBounds, type VectorDocument } from './model';

/** Make Guides: edge + centre guides from the selection bounds. */
export function guidesFromSelection(doc: VectorDocument, nodeIds: string[]): GuideDef[] {
  const selected = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (selected.length === 0) return [];
  const bounds = selected.map((n) => nodeBounds(n));
  const minX = Math.min(...bounds.map((b) => b.x));
  const maxX = Math.max(...bounds.map((b) => b.x + b.width));
  const minY = Math.min(...bounds.map((b) => b.y));
  const maxY = Math.max(...bounds.map((b) => b.y + b.height));
  const guides: GuideDef[] = [];
  for (const position of [minX, (minX + maxX) / 2, maxX]) {
    guides.push({ id: newId('guide'), orientation: 'vertical', position });
  }
  for (const position of [minY, (minY + maxY) / 2, maxY]) {
    guides.push({ id: newId('guide'), orientation: 'horizontal', position });
  }
  return guides;
}
