import type { DataModel } from '@dockflow/plugin-sheet/functions/sheet-data-model';

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown, max = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Defensive parse of a persisted data model, in the same style as the
 * other sheet/document normalisers: unknown shapes become empty,
 * never throw. */
export function normalizeDataModel(raw: unknown): DataModel {
  const root = (raw ?? {}) as Record<string, unknown>;
  return {
    tables: arr(root.tables).map((value) => {
      const table = (value ?? {}) as Record<string, unknown>;
      return {
        name: str(table.name, 120),
        columns: arr(table.columns)
          .map((column) => str(column, 120))
          .filter(Boolean),
      };
    }),
    relationships: arr(root.relationships).map((value) => {
      const rel = (value ?? {}) as Record<string, unknown>;
      return {
        fromTable: str(rel.fromTable, 120),
        fromColumn: str(rel.fromColumn, 120),
        toTable: str(rel.toTable, 120),
        toColumn: str(rel.toColumn, 120),
        active: rel.active !== false,
        crossFilter: rel.crossFilter === 'both' ? 'both' : 'single',
      };
    }),
    measures: arr(root.measures).map((value) => {
      const measure = (value ?? {}) as Record<string, unknown>;
      return {
        name: str(measure.name, 120),
        table: str(measure.table, 120),
        expression: str(measure.expression, 4000),
      };
    }),
    calculatedColumns: arr(root.calculatedColumns).map((value) => {
      const column = (value ?? {}) as Record<string, unknown>;
      return {
        table: str(column.table, 120),
        name: str(column.name, 120),
        expression: str(column.expression, 4000),
      };
    }),
  };
}
