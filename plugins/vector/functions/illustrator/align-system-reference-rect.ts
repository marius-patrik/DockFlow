import type { AlignOptions, Entry, Rect } from './align-system';
import { unionRect } from './align-system-union-rect';
import type { VectorDocument } from './model';

export const referenceRect = (
  doc: VectorDocument,
  list: Entry[],
  options: AlignOptions,
): Rect | null => {
  if (list.length === 0) return null;
  if (options.target === 'artboard') {
    const board = doc.artboards.find((b) => b.id === options.artboardId) ?? doc.artboards[0];
    return board ? { x: board.x, y: board.y, width: board.width, height: board.height } : null;
  }
  if (options.target === 'key-object') {
    const key = list.find((e) => e.node.id === options.keyNodeId) ?? list[0];
    return key ? key.rect : null;
  }
  return unionRect(list.map((e) => e.rect));
};
