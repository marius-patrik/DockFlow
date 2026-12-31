import { parseForeignKey } from './parse-foreign-key';

/** One foreign-key relationship between two tables in the ER diagram. */
export interface ErEdge {
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string | null;
}

/**
 * Every foreign-key edge in a schema, from each table's column
 * metadata (UX checklist §20 Database). Edges to tables outside the
 * loaded set are kept — the diagram names them as external targets
 * rather than dropping the relationship.
 */
export function erEdges(
  tables: readonly {
    name: string;
    columns: readonly { name: string; foreignKey: string | null }[];
  }[],
): ErEdge[] {
  const edges: ErEdge[] = [];
  for (const table of tables) {
    for (const column of table.columns) {
      const target = parseForeignKey(column.foreignKey);
      if (target) {
        edges.push({
          fromTable: table.name,
          fromColumn: column.name,
          toTable: target.table,
          toColumn: target.column,
        });
      }
    }
  }
  return edges;
}
