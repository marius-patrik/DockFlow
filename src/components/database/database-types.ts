export type Row = Record<string, unknown>;

export interface ColumnMeta {
  name: string;
  type: string;
  nullable: boolean;
  default: string | null;
  primaryKey: boolean;
  foreignKey: string | null;
}

export type Engine = 'postgres' | 'mysql' | 'sqlite';

export type ColumnType =
  | 'text'
  | 'varchar'
  | 'integer'
  | 'bigint'
  | 'boolean'
  | 'timestamptz'
  | 'datetime'
  | 'date'
  | 'numeric'
  | 'decimal'
  | 'real'
  | 'blob'
  | 'uuid'
  | 'jsonb'
  | 'json'
  | 'serial'
  | 'bigserial';

export interface SavedConnection {
  id: number;
  name: string;
  engine: Engine;
  host: string | null;
  port: number | null;
  database: string | null;
  username: string | null;
  hasPassword: boolean;
  ssl: boolean;
  filePath: string | null;
}

export interface NewColumn {
  name: string;
  type: ColumnType;
  nullable: boolean;
  primaryKey: boolean;
  default: string;
}

export interface ConfirmState {
  title: string;
  description: string;
  actionLabel: string;
  /** Outcome-labelled dismissal, e.g. "Keep table" (UX §4). */
  cancelLabel: string;
  run: () => void;
}

export interface TableEntry {
  name: string;
  type: 'table' | 'view';
  rowEstimate: number;
}
