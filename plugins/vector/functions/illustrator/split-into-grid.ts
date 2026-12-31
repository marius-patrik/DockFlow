import { type GuideDef, newId, nodeBounds, type VectorNode } from './model';
import type { SplitGridOptions } from './path-operations';

const rectNode = (
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  source: VectorNode,
): VectorNode => ({
  kind: 'path',
  id: newId('path'),
  name,
  subpaths: [
    {
      closed: true,
      anchors: [
        { point: { x, y } },
        { point: { x: x + width, y } },
        { point: { x: x + width, y: y + height } },
        { point: { x, y: y + height } },
      ],
    },
  ],
  appearance: source.appearance,
  visible: true,
  locked: false,
  layerId: source.layerId,
});

/** Split an object into a grid of rectangles over its bounds. */
export function splitIntoGrid(
  node: VectorNode,
  options: SplitGridOptions,
): { nodes: VectorNode[]; guides: GuideDef[] } {
  const bounds = nodeBounds(node);
  const totalWidth = options.totalWidth ?? bounds.width;
  const totalHeight = options.totalHeight ?? bounds.height;
  const cellWidth = (totalWidth - options.columnGutter * (options.columns - 1)) / options.columns;
  const cellHeight = (totalHeight - options.rowGutter * (options.rows - 1)) / options.rows;
  if (cellWidth <= 0 || cellHeight <= 0) return { nodes: [node], guides: [] };
  const nodes: VectorNode[] = [];
  const guides: GuideDef[] = [];
  for (let row = 0; row < options.rows; row++) {
    for (let column = 0; column < options.columns; column++) {
      const x = bounds.x + column * (cellWidth + options.columnGutter);
      const y = bounds.y + row * (cellHeight + options.rowGutter);
      nodes.push(
        rectNode(`${node.name} ${row + 1},${column + 1}`, x, y, cellWidth, cellHeight, node),
      );
      if (options.addGuides) {
        if (row === 0 && column > 0) {
          guides.push({ id: newId('guide'), orientation: 'vertical', position: x });
        }
        if (column === 0 && row > 0) {
          guides.push({ id: newId('guide'), orientation: 'horizontal', position: y });
        }
      }
    }
  }
  return { nodes, guides };
}
