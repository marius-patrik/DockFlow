import type { RowFilterCondition } from '@dockflow/client/lib/panel-ux/row-filter-condition';

export type Engine = 'postgres' | 'mysql' | 'sqlite';

export interface ConnectionConfig {
  engine: Engine;
  host?: string | null | undefined;
  port?: number | null | undefined;
  database?: string | null | undefined;
  username?: string | null | undefined;
  password?: string | null | undefined;
  ssl?: boolean | undefined;
  filePath?: string | null | undefined;
}

export interface ColumnMeta {
  name: string;
  type: string;
  nullable: boolean;
  default: string | null;
  primaryKey: boolean;
  foreignKey: string | null;
}

export interface ColumnInput {
  name: string;
  type: string;
  nullable: boolean;
  primaryKey: boolean;
  default?: string | undefined;
}

export interface RowsInput {
  schema: string;
  table: string;
  limit: number;
  offset: number;
  orderBy?: string | undefined;
  orderDir: 'asc' | 'desc';
  filter?: string | undefined;
  conditions?: RowFilterCondition[] | undefined;
  rawWhere?: string | undefined;
}

export interface QueryOutput {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  command: string;
  durationMs: number;
}

export interface QueryOptions {
  /**
   * Built-in database only: run under the restricted `dockflow_panel`
   * role with all privileges revoked on these (app-internal) tables, in
   * a single-statement transaction. Engine-enforced — raw SQL cannot
   * reach the tables, COPY to file/program, or server-file functions
   * even though the app connection itself is a superuser.
   */
  hideInternalTables?: ReadonlySet<string> | undefined;
}

export interface Driver {
  engine: Engine;
  test(): Promise<void>;
  schemas(): Promise<string[]>;
  tables(schema: string): Promise<{ name: string; type: 'table' | 'view'; rowEstimate: number }[]>;
  table(
    schema: string,
    table: string,
  ): Promise<{ columns: ColumnMeta[]; indexes: { name: string; definition: string }[] }>;
  rows(input: RowsInput): Promise<{ rows: Record<string, unknown>[]; total: number }>;
  insertRow(
    schema: string,
    table: string,
    values: Record<string, unknown>,
  ): Promise<{ row: Record<string, unknown> }>;
  updateRow(
    schema: string,
    table: string,
    pk: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<{ row: Record<string, unknown> }>;
  deleteRow(
    schema: string,
    table: string,
    pk: Record<string, unknown>,
  ): Promise<{ deleted: number }>;
  createTable(schema: string, name: string, columns: ColumnInput[]): Promise<void>;
  dropTable(schema: string, table: string, cascade: boolean): Promise<void>;
  renameTable(schema: string, table: string, newName: string): Promise<void>;
  truncateTable(schema: string, table: string, cascade: boolean): Promise<void>;
  addColumn(schema: string, table: string, column: ColumnInput): Promise<void>;
  dropColumn(schema: string, table: string, column: string): Promise<void>;
  renameColumn(schema: string, table: string, column: string, newName: string): Promise<void>;
  query(sql: string, readOnly: boolean, options?: QueryOptions): Promise<QueryOutput>;
  close(): Promise<void>;
}
