import type { ErEdge, ErNode, ErTable } from './er-diagram-types';
import { parseForeignKey } from './parse-foreign-key';

export type { ErEdge, ErNode, ErTable } from './er-diagram-types';

export const ER_NODE_WIDTH = 220;
export const ER_HEADER_HEIGHT = 28;
export const ER_ROW_HEIGHT = 18;
const ER_LAYER_GAP = 90;
const ER_NODE_GAP = 24;

export function buildErDiagram(tables: readonly ErTable[]): {
  nodes: ErNode[];
  edges: ErEdge[];
  externalReferences: ErEdge[];
  width: number;
  height: number;
} {
  const names = new Set(tables.map((table) => table.name));
  const edges: ErEdge[] = [];
  const externalReferences: ErEdge[] = [];
  for (const table of tables) {
    for (const column of table.columns) {
      const target = parseForeignKey(column.foreignKey);
      if (!target) continue;
      const edge: ErEdge = {
        fromTable: table.name,
        fromColumn: column.name,
        toTable: target.table,
        toColumn: target.column,
      };
      if (names.has(target.table)) edges.push(edge);
      else externalReferences.push(edge);
    }
  }

  // Dependency depth: a table sits one layer right of the deepest table
  // it references. Iterate to a fixed point; cycles stop improving and
  // keep the depth reached, so layout always terminates.
  const depth = new Map<string, number>(tables.map((table) => [table.name, 0]));
  for (let pass = 0; pass < tables.length; pass += 1) {
    let changed = false;
    for (const edge of edges) {
      if (edge.fromTable === edge.toTable) continue;
      const wanted = (depth.get(edge.toTable) ?? 0) + 1;
      if (wanted > (depth.get(edge.fromTable) ?? 0) && wanted <= tables.length) {
        depth.set(edge.fromTable, wanted);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const layers = new Map<number, ErTable[]>();
  for (const table of [...tables].sort((a, b) => a.name.localeCompare(b.name))) {
    const layer = depth.get(table.name) ?? 0;
    const bucket = layers.get(layer);
    if (bucket) bucket.push(table);
    else layers.set(layer, [table]);
  }

  const nodes: ErNode[] = [];
  let height = 0;
  for (const [layer, layerTables] of [...layers.entries()].sort((a, b) => a[0] - b[0])) {
    let y = 0;
    for (const table of layerTables) {
      const nodeHeight = ER_HEADER_HEIGHT + Math.max(1, table.columns.length) * ER_ROW_HEIGHT;
      nodes.push({
        ...table,
        x: layer * (ER_NODE_WIDTH + ER_LAYER_GAP),
        y,
        width: ER_NODE_WIDTH,
        height: nodeHeight,
      });
      y += nodeHeight + ER_NODE_GAP;
    }
    height = Math.max(height, y - ER_NODE_GAP);
  }
  const layerCount = layers.size;
  return {
    nodes,
    edges,
    externalReferences,
    width: layerCount === 0 ? 0 : layerCount * ER_NODE_WIDTH + (layerCount - 1) * ER_LAYER_GAP,
    height,
  };
}
