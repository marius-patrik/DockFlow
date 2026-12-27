import { Database } from 'bun:sqlite';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { TRPCError } from '@trpc/server';
import mysql from 'mysql2/promise';
import { Pool, type QueryResult } from 'pg';
import { getPool } from '../db';

/**
 * Database drivers for the Database panel: Postgres, MySQL/MariaDB and
 * SQLite behind one interface. Identifiers are validated against the
 * engine's catalog and always quoted; values are always parameterised.
 * The raw-SQL surface (query) enforces read-only mode in the engine itself.
 */

export type Engine = 'postgres' | 'mysql' | 'sqlite';

export interface ConnectionConfig {
  engine: Engine;
  host?: string | null;
  port?: number | null;
  database?: string | null;
  username?: string | null;
  password?: string | null;
  ssl?: boolean;
  filePath?: string | null;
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
  default?: string;
}

export interface RowsInput {
  schema: string;
  table: string;
  limit: number;
  offset: number;
  orderBy?: string;
  orderDir: 'asc' | 'desc';
  filter?: string;
}

export interface QueryOutput {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  command: string;
  durationMs: number;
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
  query(sql: string, readOnly: boolean): Promise<QueryOutput>;
  close(): Promise<void>;
}

export const MAX_LIMIT = 500;
const MAX_QUERY_ROWS = 1000;
const STATEMENT_TIMEOUT_MS = 15_000;
const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_$]*$/;

/** Column types the UI offers per engine; anything else is rejected. */
export const COLUMN_TYPES: Record<Engine, readonly string[]> = {
  postgres: [
    'text',
    'varchar',
    'integer',
    'bigint',
    'boolean',
    'timestamptz',
    'date',
    'numeric',
    'uuid',
    'jsonb',
    'serial',
    'bigserial',
  ],
  mysql: [
    'text',
    'varchar',
    'integer',
    'bigint',
    'boolean',
    'datetime',
    'date',
    'decimal',
    'json',
    'serial',
    'bigserial',
  ],
  sqlite: ['text', 'integer', 'real', 'blob', 'numeric', 'boolean', 'datetime', 'json', 'serial'],
};

export function badRequest(message: string): TRPCError {
  return new TRPCError({ code: 'BAD_REQUEST', message });
}

export function engineError(error: unknown): TRPCError {
  if (error instanceof TRPCError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new TRPCError({ code: 'BAD_REQUEST', message });
}

export function assertIdent(name: string, label: string): void {
  if (!IDENT_RE.test(name) || name.length > 63) {
    throw badRequest(`Invalid ${label} name: ${JSON.stringify(name)}`);
  }
}

export function jsonSafe(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (Buffer.isBuffer(value)) return `base64:${value.toString('base64')}`;
  if (value instanceof Uint8Array) return `base64:${Buffer.from(value).toString('base64')}`;
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        jsonSafe(entry),
      ]),
    );
  }
  return value;
}

export function jsonSafeRow(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, jsonSafe(value)]));
}

function checkedValues(
  columns: ColumnMeta[],
  values: Record<string, unknown>,
): { names: string[]; params: unknown[] } {
  const known = new Set(columns.map((column) => column.name));
  const names = Object.keys(values);
  for (const name of names) {
    if (!known.has(name)) throw badRequest(`Unknown column "${name}"`);
  }
  return {
    names,
    params: names.map((name) => {
      const value = values[name];
      return value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
    }),
  };
}

function pkNames(columns: ColumnMeta[], pk: Record<string, unknown>): string[] {
  const pkColumns = columns.filter((column) => column.primaryKey).map((column) => column.name);
  if (pkColumns.length === 0) {
    throw badRequest('Table has no primary key; use the SQL tab to modify rows');
  }
  const provided = Object.keys(pk).sort();
  if (JSON.stringify(provided) !== JSON.stringify([...pkColumns].sort())) {
    throw badRequest(`Primary key must be exactly: ${pkColumns.join(', ')}`);
  }
  return pkColumns;
}

function likePattern(filter: string): string {
  return `%${filter.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`;
}

function columnDdl(engine: Engine, column: ColumnInput, quote: (name: string) => string): string {
  assertIdent(column.name, 'column');
  if (!COLUMN_TYPES[engine].includes(column.type)) {
    throw badRequest(`Type "${column.type}" is not allowed for ${engine}`);
  }
  let type = column.type;
  if (engine === 'mysql') {
    if (type === 'serial' || type === 'bigserial') type = 'bigint auto_increment';
    else if (type === 'boolean') type = 'tinyint(1)';
    else if (type === 'varchar') type = 'varchar(255)';
    else if (type === 'integer') type = 'int';
  }
  if (engine === 'sqlite') {
    if (type === 'serial') type = 'integer';
    else type = type.toUpperCase();
  }
  const parts = [quote(column.name), type];
  if (column.primaryKey) parts.push('primary key');
  else if (!column.nullable) parts.push('not null');
  if (column.default !== undefined && column.default.trim() !== '') {
    // SQL expression typed by the signed-in user in their own database
    // client; same trust level as the SQL tab.
    parts.push(`default ${column.default}`);
  }
  return parts.join(' ');
}

/* ------------------------------------------------------------------ */
/* Password encryption (AES-256-GCM)                                   */
/* ------------------------------------------------------------------ */

function encryptionKey(): Buffer {
  const secret = process.env.DB_CONNECTION_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Set DB_CONNECTION_SECRET (or BETTER_AUTH_SECRET) to store connection passwords',
    });
  }
  return createHash('sha256').update(secret).digest();
}

export function encryptPassword(password: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  return [
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    encrypted.toString('base64'),
  ].join('.');
}

export function decryptPassword(stored: string): string {
  const [iv, tag, data] = stored.split('.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString(
    'utf8',
  );
}

/* ------------------------------------------------------------------ */
/* Postgres                                                            */
/* ------------------------------------------------------------------ */

const quotePg = (name: string) => `"${name.replaceAll('"', '""')}"`;

class PostgresDriver implements Driver {
  engine = 'postgres' as const;
  constructor(
    private poolInstance: Pool,
    private owned: boolean,
  ) {}

  private async q<R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<QueryResult<R>> {
    try {
      return await this.poolInstance.query<R>(text, params);
    } catch (error) {
      throw engineError(error);
    }
  }

  async test(): Promise<void> {
    await this.q('select 1');
  }

  async close(): Promise<void> {
    if (this.owned) await this.poolInstance.end().catch(() => undefined);
  }

  private async assertSchema(schema: string): Promise<void> {
    assertIdent(schema, 'schema');
    const { rows } = await this.q(
      `select 1 from information_schema.schemata where schema_name = $1
         and schema_name not in ('pg_catalog', 'information_schema', 'pg_toast')`,
      [schema],
    );
    if (rows.length === 0) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Schema "${schema}" does not exist` });
    }
  }

  private async assertTable(schema: string, table: string): Promise<void> {
    await this.assertSchema(schema);
    assertIdent(table, 'table');
    const { rows } = await this.q(
      `select 1 from information_schema.tables where table_schema = $1 and table_name = $2`,
      [schema, table],
    );
    if (rows.length === 0) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `Table "${schema}"."${table}" does not exist`,
      });
    }
  }

  private async columns(schema: string, table: string): Promise<ColumnMeta[]> {
    const { rows } = await this.q<{
      name: string;
      type: string;
      nullable: boolean;
      default: string | null;
      primary_key: boolean;
      foreign_key: string | null;
    }>(
      `select c.column_name as name,
              case when c.data_type in ('USER-DEFINED', 'ARRAY') then c.udt_name
                   else c.data_type end as type,
              c.is_nullable = 'YES' as nullable,
              c.column_default as default,
              exists (
                select 1 from information_schema.table_constraints tc
                join information_schema.key_column_usage kcu
                  on kcu.constraint_name = tc.constraint_name
                 and kcu.table_schema = tc.table_schema
                where tc.constraint_type = 'PRIMARY KEY'
                  and tc.table_schema = c.table_schema
                  and tc.table_name = c.table_name
                  and kcu.column_name = c.column_name
              ) as primary_key,
              (
                select ccu.table_schema || '.' || ccu.table_name || '(' || ccu.column_name || ')'
                from information_schema.table_constraints tc
                join information_schema.key_column_usage kcu
                  on kcu.constraint_name = tc.constraint_name
                 and kcu.table_schema = tc.table_schema
                join information_schema.constraint_column_usage ccu
                  on ccu.constraint_name = tc.constraint_name
                where tc.constraint_type = 'FOREIGN KEY'
                  and tc.table_schema = c.table_schema
                  and tc.table_name = c.table_name
                  and kcu.column_name = c.column_name
                limit 1
              ) as foreign_key
         from information_schema.columns c
        where c.table_schema = $1 and c.table_name = $2
        order by c.ordinal_position`,
      [schema, table],
    );
    return rows.map((row) => ({
      name: row.name,
      type: row.type,
      nullable: row.nullable,
      default: row.default,
      primaryKey: row.primary_key,
      foreignKey: row.foreign_key,
    }));
  }

  async schemas(): Promise<string[]> {
    const { rows } = await this.q<{ schema_name: string }>(
      `select schema_name from information_schema.schemata
        where schema_name not in ('pg_catalog', 'information_schema', 'pg_toast')
        order by case when schema_name = 'public' then 0 else 1 end, schema_name`,
    );
    return rows.map((row) => row.schema_name);
  }

  async tables(schema: string) {
    await this.assertSchema(schema);
    const { rows } = await this.q<{ name: string; type: string; row_estimate: string }>(
      `select t.table_name as name,
              case when t.table_type = 'VIEW' then 'view' else 'table' end as type,
              coalesce(c.reltuples, 0)::bigint as row_estimate
         from information_schema.tables t
         left join pg_namespace n on n.nspname = t.table_schema
         left join pg_class c on c.relname = t.table_name and c.relnamespace = n.oid
        where t.table_schema = $1
        order by t.table_name`,
      [schema],
    );
    return rows.map((row) => ({
      name: row.name,
      type: row.type as 'table' | 'view',
      rowEstimate: Number(row.row_estimate),
    }));
  }

  async table(schema: string, table: string) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const { rows: indexes } = await this.q<{ name: string; definition: string }>(
      `select indexname as name, indexdef as definition
         from pg_indexes where schemaname = $1 and tablename = $2 order by indexname`,
      [schema, table],
    );
    return { columns, indexes };
  }

  async rows(input: RowsInput) {
    await this.assertTable(input.schema, input.table);
    const columns = await this.columns(input.schema, input.table);
    const target = `${quotePg(input.schema)}.${quotePg(input.table)}`;
    const params: unknown[] = [];
    let where = '';
    if (input.filter?.trim()) {
      params.push(likePattern(input.filter.trim()));
      where = ` where (${columns
        .map((column) => `${quotePg(column.name)}::text ilike $1 escape '\\'`)
        .join(' or ')})`;
    }
    let order = '';
    if (input.orderBy) {
      if (!columns.some((column) => column.name === input.orderBy)) {
        throw badRequest(`Unknown orderBy column "${input.orderBy}"`);
      }
      order = ` order by ${quotePg(input.orderBy)} ${input.orderDir}`;
    }
    const totalResult = await this.q<{ total: string }>(
      `select count(*)::bigint as total from ${target}${where}`,
      params,
    );
    const { rows } = await this.q(
      `select * from ${target}${where}${order} limit $${params.length + 1} offset $${params.length + 2}`,
      [...params, input.limit, input.offset],
    );
    return { rows: rows.map(jsonSafeRow), total: Number(totalResult.rows[0]?.total ?? 0) };
  }

  async insertRow(schema: string, table: string, values: Record<string, unknown>) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const { names, params } = checkedValues(columns, values);
    const target = `${quotePg(schema)}.${quotePg(table)}`;
    const text =
      names.length === 0
        ? `insert into ${target} default values returning *`
        : `insert into ${target} (${names.map(quotePg).join(', ')})
           values (${names.map((_, index) => `$${index + 1}`).join(', ')}) returning *`;
    const { rows } = await this.q(text, params);
    return { row: jsonSafeRow(rows[0] ?? {}) };
  }

  async updateRow(
    schema: string,
    table: string,
    pk: Record<string, unknown>,
    values: Record<string, unknown>,
  ) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const { names, params } = checkedValues(columns, values);
    if (names.length === 0) throw badRequest('No values to update');
    const pkColumns = pkNames(columns, pk);
    const where = pkColumns.map((name, i) => `${quotePg(name)} = $${i + 1}`).join(' and ');
    const sets = names
      .map((name, i) => `${quotePg(name)} = $${pkColumns.length + i + 1}`)
      .join(', ');
    const { rows } = await this.q(
      `update ${quotePg(schema)}.${quotePg(table)} set ${sets} where ${where} returning *`,
      [...pkColumns.map((name) => pk[name]), ...params],
    );
    if (rows.length === 0) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Row not found for that primary key' });
    }
    return { row: jsonSafeRow(rows[0]) };
  }

  async deleteRow(schema: string, table: string, pk: Record<string, unknown>) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const pkColumns = pkNames(columns, pk);
    const where = pkColumns.map((name, i) => `${quotePg(name)} = $${i + 1}`).join(' and ');
    const result = await this.q(
      `delete from ${quotePg(schema)}.${quotePg(table)} where ${where}`,
      pkColumns.map((name) => pk[name]),
    );
    return { deleted: result.rowCount ?? 0 };
  }

  async createTable(schema: string, name: string, columns: ColumnInput[]): Promise<void> {
    await this.assertSchema(schema);
    assertIdent(name, 'table');
    const ddl = columns.map((column) => columnDdl('postgres', column, quotePg)).join(', ');
    await this.q(`create table ${quotePg(schema)}.${quotePg(name)} (${ddl})`);
  }

  async dropTable(schema: string, table: string, cascade: boolean): Promise<void> {
    await this.assertTable(schema, table);
    await this.q(`drop table ${quotePg(schema)}.${quotePg(table)}${cascade ? ' cascade' : ''}`);
  }

  async renameTable(schema: string, table: string, newName: string): Promise<void> {
    await this.assertTable(schema, table);
    assertIdent(newName, 'table');
    await this.q(`alter table ${quotePg(schema)}.${quotePg(table)} rename to ${quotePg(newName)}`);
  }

  async truncateTable(schema: string, table: string, cascade: boolean): Promise<void> {
    await this.assertTable(schema, table);
    await this.q(`truncate table ${quotePg(schema)}.${quotePg(table)}${cascade ? ' cascade' : ''}`);
  }

  async addColumn(schema: string, table: string, column: ColumnInput): Promise<void> {
    await this.assertTable(schema, table);
    await this.q(
      `alter table ${quotePg(schema)}.${quotePg(table)} add column ${columnDdl('postgres', column, quotePg)}`,
    );
  }

  async dropColumn(schema: string, table: string, column: string): Promise<void> {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    if (!columns.some((entry) => entry.name === column)) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${column}" not found` });
    }
    await this.q(`alter table ${quotePg(schema)}.${quotePg(table)} drop column ${quotePg(column)}`);
  }

  async renameColumn(
    schema: string,
    table: string,
    column: string,
    newName: string,
  ): Promise<void> {
    await this.assertTable(schema, table);
    assertIdent(newName, 'column');
    const columns = await this.columns(schema, table);
    if (!columns.some((entry) => entry.name === column)) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${column}" not found` });
    }
    await this.q(
      `alter table ${quotePg(schema)}.${quotePg(table)} rename column ${quotePg(column)} to ${quotePg(newName)}`,
    );
  }

  async query(sql: string, readOnly: boolean): Promise<QueryOutput> {
    const client = await this.poolInstance.connect();
    const started = performance.now();
    try {
      await client.query(`set statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
      let result: QueryResult | QueryResult[];
      if (readOnly) {
        await client.query('begin read only');
        try {
          result = await client.query(sql);
        } finally {
          await client.query('rollback').catch(() => undefined);
        }
      } else {
        result = await client.query(sql);
      }
      const last = Array.isArray(result) ? result[result.length - 1] : result;
      const rows = (last?.rows ?? []) as Record<string, unknown>[];
      return {
        columns: (last?.fields ?? []).map((field: { name: string }) => field.name),
        rows: rows.slice(0, MAX_QUERY_ROWS).map(jsonSafeRow),
        rowCount: last?.rowCount ?? rows.length,
        command: last?.command ?? '',
        durationMs: Math.round(performance.now() - started),
      };
    } catch (error) {
      throw engineError(error);
    } finally {
      await client.query('reset statement_timeout').catch(() => undefined);
      client.release();
    }
  }
}

/* ------------------------------------------------------------------ */
/* MySQL / MariaDB                                                     */
/* ------------------------------------------------------------------ */

const quoteMysql = (name: string) => `\`${name.replaceAll('`', '``')}\``;

class MysqlDriver implements Driver {
  engine = 'mysql' as const;
  constructor(private poolInstance: mysql.Pool) {}

  private async q<R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<R[]> {
    try {
      const [rows] = await this.poolInstance.query(text, params);
      return rows as R[];
    } catch (error) {
      throw engineError(error);
    }
  }

  async test(): Promise<void> {
    await this.q('select 1');
  }

  async close(): Promise<void> {
    await this.poolInstance.end().catch(() => undefined);
  }

  private async assertSchema(schema: string): Promise<void> {
    assertIdent(schema, 'schema');
    const rows = await this.q(
      `select 1 as ok from information_schema.schemata where schema_name = ?
         and schema_name not in ('information_schema', 'mysql', 'performance_schema', 'sys')`,
      [schema],
    );
    if (rows.length === 0) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Database "${schema}" does not exist` });
    }
  }

  private async assertTable(schema: string, table: string): Promise<void> {
    await this.assertSchema(schema);
    assertIdent(table, 'table');
    const rows = await this.q(
      `select 1 as ok from information_schema.tables where table_schema = ? and table_name = ?`,
      [schema, table],
    );
    if (rows.length === 0) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `Table "${schema}"."${table}" does not exist`,
      });
    }
  }

  private async columns(schema: string, table: string): Promise<ColumnMeta[]> {
    const rows = await this.q<{
      name: string;
      type: string;
      nullable: number;
      default: string | null;
      primary_key: number;
      foreign_key: string | null;
    }>(
      `select c.column_name as name, c.column_type as type,
              c.is_nullable = 'YES' as nullable,
              c.column_default as \`default\`,
              c.column_key = 'PRI' as primary_key,
              (select concat(kcu.referenced_table_schema, '.', kcu.referenced_table_name,
                             '(', kcu.referenced_column_name, ')')
                 from information_schema.key_column_usage kcu
                where kcu.table_schema = c.table_schema
                  and kcu.table_name = c.table_name
                  and kcu.column_name = c.column_name
                  and kcu.referenced_table_name is not null
                limit 1) as foreign_key
         from information_schema.columns c
        where c.table_schema = ? and c.table_name = ?
        order by c.ordinal_position`,
      [schema, table],
    );
    return rows.map((row) => ({
      name: row.name,
      type: row.type,
      nullable: Boolean(row.nullable),
      default: row.default,
      primaryKey: Boolean(row.primary_key),
      foreignKey: row.foreign_key,
    }));
  }

  async schemas(): Promise<string[]> {
    const rows = await this.q<{ schema_name: string }>(
      `select schema_name from information_schema.schemata
        where schema_name not in ('information_schema', 'mysql', 'performance_schema', 'sys')
        order by schema_name`,
    );
    return rows.map((row) => row.schema_name);
  }

  async tables(schema: string) {
    await this.assertSchema(schema);
    const rows = await this.q<{ name: string; type: string; row_estimate: number | null }>(
      `select table_name as name,
              case when table_type = 'VIEW' then 'view' else 'table' end as type,
              table_rows as row_estimate
         from information_schema.tables where table_schema = ? order by table_name`,
      [schema],
    );
    return rows.map((row) => ({
      name: row.name,
      type: row.type as 'table' | 'view',
      rowEstimate: Number(row.row_estimate ?? 0),
    }));
  }

  async table(schema: string, table: string) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const rows = await this.q<{ index_name: string; column_name: string; non_unique: number }>(
      `select index_name, column_name, non_unique from information_schema.statistics
        where table_schema = ? and table_name = ? order by index_name, seq_in_index`,
      [schema, table],
    );
    const byIndex = new Map<string, { columns: string[]; unique: boolean }>();
    for (const row of rows) {
      const entry = byIndex.get(row.index_name) ?? { columns: [], unique: !row.non_unique };
      entry.columns.push(row.column_name);
      byIndex.set(row.index_name, entry);
    }
    return {
      columns,
      indexes: [...byIndex.entries()].map(([name, entry]) => ({
        name,
        definition: `${entry.unique ? 'unique ' : ''}(${entry.columns.join(', ')})`,
      })),
    };
  }

  async rows(input: RowsInput) {
    await this.assertTable(input.schema, input.table);
    const columns = await this.columns(input.schema, input.table);
    const target = `${quoteMysql(input.schema)}.${quoteMysql(input.table)}`;
    const params: unknown[] = [];
    let where = '';
    if (input.filter?.trim()) {
      const pattern = likePattern(input.filter.trim());
      where = ` where (${columns
        .map((column) => `cast(${quoteMysql(column.name)} as char) like ? escape '\\\\'`)
        .join(' or ')})`;
      params.push(...columns.map(() => pattern));
    }
    let order = '';
    if (input.orderBy) {
      if (!columns.some((column) => column.name === input.orderBy)) {
        throw badRequest(`Unknown orderBy column "${input.orderBy}"`);
      }
      order = ` order by ${quoteMysql(input.orderBy)} ${input.orderDir}`;
    }
    const totalRows = await this.q<{ total: number }>(
      `select count(*) as total from ${target}${where}`,
      params,
    );
    const rows = await this.q(`select * from ${target}${where}${order} limit ? offset ?`, [
      ...params,
      input.limit,
      input.offset,
    ]);
    return { rows: rows.map(jsonSafeRow), total: Number(totalRows[0]?.total ?? 0) };
  }

  async insertRow(schema: string, table: string, values: Record<string, unknown>) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const { names, params } = checkedValues(columns, values);
    const target = `${quoteMysql(schema)}.${quoteMysql(table)}`;
    try {
      const [result] = await this.poolInstance.query(
        names.length === 0
          ? `insert into ${target} () values ()`
          : `insert into ${target} (${names.map(quoteMysql).join(', ')})
             values (${names.map(() => '?').join(', ')})`,
        params,
      );
      const insertId = (result as mysql.ResultSetHeader).insertId;
      const pk = columns.filter((column) => column.primaryKey);
      if (insertId && pk.length === 1) {
        const rows = await this.q(`select * from ${target} where ${quoteMysql(pk[0].name)} = ?`, [
          insertId,
        ]);
        if (rows[0]) return { row: jsonSafeRow(rows[0]) };
      }
      return { row: jsonSafeRow(values) };
    } catch (error) {
      throw engineError(error);
    }
  }

  async updateRow(
    schema: string,
    table: string,
    pk: Record<string, unknown>,
    values: Record<string, unknown>,
  ) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const { names, params } = checkedValues(columns, values);
    if (names.length === 0) throw badRequest('No values to update');
    const pkColumns = pkNames(columns, pk);
    const target = `${quoteMysql(schema)}.${quoteMysql(table)}`;
    const where = pkColumns.map((name) => `${quoteMysql(name)} = ?`).join(' and ');
    const sets = names.map((name) => `${quoteMysql(name)} = ?`).join(', ');
    try {
      const [result] = await this.poolInstance.query(
        `update ${target} set ${sets} where ${where}`,
        [...params, ...pkColumns.map((name) => pk[name])],
      );
      if ((result as mysql.ResultSetHeader).affectedRows === 0) {
        // MySQL reports 0 when values are unchanged too; verify existence.
        const existing = await this.q(`select * from ${target} where ${where}`, [
          ...pkColumns.map((name) => pk[name]),
        ]);
        if (!existing[0]) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Row not found for that primary key',
          });
        }
        return { row: jsonSafeRow(existing[0]) };
      }
      const rows = await this.q(`select * from ${target} where ${where}`, [
        ...pkColumns.map((name) => pk[name]),
      ]);
      return { row: jsonSafeRow(rows[0] ?? {}) };
    } catch (error) {
      throw engineError(error);
    }
  }

  async deleteRow(schema: string, table: string, pk: Record<string, unknown>) {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    const pkColumns = pkNames(columns, pk);
    const where = pkColumns.map((name) => `${quoteMysql(name)} = ?`).join(' and ');
    try {
      const [result] = await this.poolInstance.query(
        `delete from ${quoteMysql(schema)}.${quoteMysql(table)} where ${where}`,
        pkColumns.map((name) => pk[name]),
      );
      return { deleted: (result as mysql.ResultSetHeader).affectedRows };
    } catch (error) {
      throw engineError(error);
    }
  }

  async createTable(schema: string, name: string, columns: ColumnInput[]): Promise<void> {
    await this.assertSchema(schema);
    assertIdent(name, 'table');
    const ddl = columns.map((column) => columnDdl('mysql', column, quoteMysql)).join(', ');
    await this.q(`create table ${quoteMysql(schema)}.${quoteMysql(name)} (${ddl})`);
  }

  async dropTable(schema: string, table: string, _cascade: boolean): Promise<void> {
    await this.assertTable(schema, table);
    await this.q(`drop table ${quoteMysql(schema)}.${quoteMysql(table)}`);
  }

  async renameTable(schema: string, table: string, newName: string): Promise<void> {
    await this.assertTable(schema, table);
    assertIdent(newName, 'table');
    await this.q(
      `rename table ${quoteMysql(schema)}.${quoteMysql(table)} to ${quoteMysql(schema)}.${quoteMysql(newName)}`,
    );
  }

  async truncateTable(schema: string, table: string, _cascade: boolean): Promise<void> {
    await this.assertTable(schema, table);
    await this.q(`truncate table ${quoteMysql(schema)}.${quoteMysql(table)}`);
  }

  async addColumn(schema: string, table: string, column: ColumnInput): Promise<void> {
    await this.assertTable(schema, table);
    await this.q(
      `alter table ${quoteMysql(schema)}.${quoteMysql(table)} add column ${columnDdl('mysql', column, quoteMysql)}`,
    );
  }

  async dropColumn(schema: string, table: string, column: string): Promise<void> {
    await this.assertTable(schema, table);
    const columns = await this.columns(schema, table);
    if (!columns.some((entry) => entry.name === column)) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${column}" not found` });
    }
    await this.q(
      `alter table ${quoteMysql(schema)}.${quoteMysql(table)} drop column ${quoteMysql(column)}`,
    );
  }

  async renameColumn(
    schema: string,
    table: string,
    column: string,
    newName: string,
  ): Promise<void> {
    await this.assertTable(schema, table);
    assertIdent(newName, 'column');
    const columns = await this.columns(schema, table);
    if (!columns.some((entry) => entry.name === column)) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${column}" not found` });
    }
    await this.q(
      `alter table ${quoteMysql(schema)}.${quoteMysql(table)} rename column ${quoteMysql(column)} to ${quoteMysql(newName)}`,
    );
  }

  async query(sql: string, readOnly: boolean): Promise<QueryOutput> {
    const started = performance.now();
    const connection = await this.poolInstance.getConnection();
    try {
      await connection
        .query(`set session max_execution_time = ${STATEMENT_TIMEOUT_MS}`)
        .catch(() => undefined);
      let result: unknown;
      let fields: mysql.FieldPacket[] | undefined;
      if (readOnly) {
        await connection.query('start transaction read only');
        try {
          [result, fields] = await connection.query(sql);
        } finally {
          await connection.query('rollback').catch(() => undefined);
        }
      } else {
        [result, fields] = await connection.query(sql);
      }
      // Multi-statement: mysql2 returns an array of result sets.
      let rows: Record<string, unknown>[] = [];
      let rowCount = 0;
      let command = '';
      const last =
        Array.isArray(result) && result.length > 0 && Array.isArray(result[0])
          ? result[result.length - 1]
          : result;
      if (Array.isArray(last)) {
        rows = last as Record<string, unknown>[];
        rowCount = rows.length;
        command = 'SELECT';
      } else if (last && typeof last === 'object') {
        rowCount = (last as mysql.ResultSetHeader).affectedRows ?? 0;
        command = 'OK';
      }
      const fieldList = Array.isArray(fields) ? fields.flat() : [];
      return {
        columns:
          fieldList.length > 0
            ? fieldList.map((field) => field.name)
            : rows[0]
              ? Object.keys(rows[0])
              : [],
        rows: rows.slice(0, MAX_QUERY_ROWS).map(jsonSafeRow),
        rowCount,
        command,
        durationMs: Math.round(performance.now() - started),
      };
    } catch (error) {
      throw engineError(error);
    } finally {
      connection.release();
    }
  }
}

/* ------------------------------------------------------------------ */
/* SQLite                                                              */
/* ------------------------------------------------------------------ */

const quoteSqlite = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** SQLite files live under <project>/data — never arbitrary FS paths. */
export function resolveSqlitePath(filePath: string): string {
  const dataDir = resolve(process.cwd(), 'data');
  const resolved = resolve(dataDir, filePath);
  if (resolved !== dataDir && !resolved.startsWith(dataDir + sep)) {
    throw badRequest('SQLite file must be inside the project data/ directory');
  }
  if (!/\.(db|sqlite|sqlite3)$/i.test(resolved)) {
    throw badRequest('SQLite file must end in .db, .sqlite or .sqlite3');
  }
  mkdirSync(dirname(resolved), { recursive: true });
  return resolved;
}

class SqliteDriver implements Driver {
  engine = 'sqlite' as const;
  private db: Database;
  constructor(filePath: string) {
    this.db = new Database(resolveSqlitePath(filePath), { create: true });
    this.db.run('pragma journal_mode = wal');
    this.db.run('pragma foreign_keys = on');
  }

  private all<R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): R[] {
    try {
      return this.db.query(text).all(...(params as never[])) as R[];
    } catch (error) {
      throw engineError(error);
    }
  }

  private run(text: string, params: unknown[] = []): { changes: number } {
    try {
      return this.db.run(text, params as never[]);
    } catch (error) {
      throw engineError(error);
    }
  }

  async test(): Promise<void> {
    this.all('select 1 as ok');
  }

  async close(): Promise<void> {
    this.db.close();
  }

  private assertSchema(schema: string): void {
    if (schema !== 'main') {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Schema "${schema}" does not exist` });
    }
  }

  private assertTable(table: string): void {
    assertIdent(table, 'table');
    const rows = this.all(
      `select 1 as ok from sqlite_master where name = ? and type in ('table', 'view')`,
      [table],
    );
    if (rows.length === 0) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Table "${table}" does not exist` });
    }
  }

  private columns(table: string): ColumnMeta[] {
    const infos = this.all<{
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
      pk: number;
    }>(`pragma table_info(${quoteSqlite(table)})`);
    const fks = this.all<{ from: string; table: string; to: string | null }>(
      `pragma foreign_key_list(${quoteSqlite(table)})`,
    );
    return infos.map((info) => {
      const fk = fks.find((entry) => entry.from === info.name);
      return {
        name: info.name,
        type: info.type || 'any',
        nullable: !info.notnull && !info.pk,
        default: info.dflt_value,
        primaryKey: info.pk > 0,
        foreignKey: fk ? `${fk.table}(${fk.to ?? 'rowid'})` : null,
      };
    });
  }

  async schemas(): Promise<string[]> {
    return ['main'];
  }

  async tables(schema: string) {
    this.assertSchema(schema);
    const rows = this.all<{ name: string; type: string }>(
      `select name, type from sqlite_master
        where type in ('table', 'view') and name not like 'sqlite_%' order by name`,
    );
    return rows.map((row) => {
      let rowEstimate = 0;
      if (row.type === 'table') {
        try {
          const counted = this.all<{ total: number }>(
            `select count(*) as total from ${quoteSqlite(row.name)}`,
          );
          rowEstimate = Number(counted[0]?.total ?? 0);
        } catch {
          rowEstimate = 0;
        }
      }
      return { name: row.name, type: row.type as 'table' | 'view', rowEstimate };
    });
  }

  async table(schema: string, table: string) {
    this.assertSchema(schema);
    this.assertTable(table);
    const columns = this.columns(table);
    const indexRows = this.all<{ name: string; unique: number }>(
      `pragma index_list(${quoteSqlite(table)})`,
    );
    const indexes = indexRows.map((index) => {
      const cols = this.all<{ name: string }>(`pragma index_info(${quoteSqlite(index.name)})`);
      return {
        name: index.name,
        definition: `${index.unique ? 'unique ' : ''}(${cols.map((col) => col.name).join(', ')})`,
      };
    });
    return { columns, indexes };
  }

  async rows(input: RowsInput) {
    this.assertSchema(input.schema);
    this.assertTable(input.table);
    const columns = this.columns(input.table);
    const params: unknown[] = [];
    let where = '';
    if (input.filter?.trim()) {
      const pattern = likePattern(input.filter.trim());
      where = ` where (${columns
        .map((column) => `cast(${quoteSqlite(column.name)} as text) like ? escape '\\'`)
        .join(' or ')})`;
      params.push(...columns.map(() => pattern));
    }
    let order = '';
    if (input.orderBy) {
      if (!columns.some((column) => column.name === input.orderBy)) {
        throw badRequest(`Unknown orderBy column "${input.orderBy}"`);
      }
      order = ` order by ${quoteSqlite(input.orderBy)} ${input.orderDir}`;
    }
    const totalRows = this.all<{ total: number }>(
      `select count(*) as total from ${quoteSqlite(input.table)}${where}`,
      params,
    );
    const rows = this.all(
      `select * from ${quoteSqlite(input.table)}${where}${order} limit ? offset ?`,
      [...params, input.limit, input.offset],
    );
    return { rows: rows.map(jsonSafeRow), total: Number(totalRows[0]?.total ?? 0) };
  }

  async insertRow(schema: string, table: string, values: Record<string, unknown>) {
    this.assertSchema(schema);
    this.assertTable(table);
    const columns = this.columns(table);
    const { names, params } = checkedValues(columns, values);
    const text =
      names.length === 0
        ? `insert into ${quoteSqlite(table)} default values returning *`
        : `insert into ${quoteSqlite(table)} (${names.map(quoteSqlite).join(', ')})
           values (${names.map(() => '?').join(', ')}) returning *`;
    const rows = this.all(text, params);
    return { row: jsonSafeRow(rows[0] ?? {}) };
  }

  async updateRow(
    schema: string,
    table: string,
    pk: Record<string, unknown>,
    values: Record<string, unknown>,
  ) {
    this.assertSchema(schema);
    this.assertTable(table);
    const columns = this.columns(table);
    const { names, params } = checkedValues(columns, values);
    if (names.length === 0) throw badRequest('No values to update');
    const pkColumns = pkNames(columns, pk);
    const where = pkColumns.map((name) => `${quoteSqlite(name)} = ?`).join(' and ');
    const sets = names.map((name) => `${quoteSqlite(name)} = ?`).join(', ');
    const rows = this.all(`update ${quoteSqlite(table)} set ${sets} where ${where} returning *`, [
      ...params,
      ...pkColumns.map((name) => pk[name]),
    ]);
    if (rows.length === 0) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Row not found for that primary key' });
    }
    return { row: jsonSafeRow(rows[0]) };
  }

  async deleteRow(schema: string, table: string, pk: Record<string, unknown>) {
    this.assertSchema(schema);
    this.assertTable(table);
    const columns = this.columns(table);
    const pkColumns = pkNames(columns, pk);
    const where = pkColumns.map((name) => `${quoteSqlite(name)} = ?`).join(' and ');
    const result = this.run(
      `delete from ${quoteSqlite(table)} where ${where}`,
      pkColumns.map((name) => pk[name]),
    );
    return { deleted: result.changes };
  }

  async createTable(schema: string, name: string, columns: ColumnInput[]): Promise<void> {
    this.assertSchema(schema);
    assertIdent(name, 'table');
    const pkCount = columns.filter((column) => column.primaryKey).length;
    let ddl: string;
    if (pkCount > 1) {
      const parts = columns.map((column) =>
        columnDdl('sqlite', { ...column, primaryKey: false }, quoteSqlite),
      );
      const pk = columns
        .filter((column) => column.primaryKey)
        .map((column) => quoteSqlite(column.name))
        .join(', ');
      ddl = [...parts, `primary key (${pk})`].join(', ');
    } else {
      ddl = columns
        .map((column) => {
          const part = columnDdl('sqlite', column, quoteSqlite);
          // INTEGER PRIMARY KEY = rowid alias (autoincrement semantics).
          return column.primaryKey && column.type === 'serial'
            ? `${quoteSqlite(column.name)} integer primary key autoincrement`
            : part;
        })
        .join(', ');
    }
    this.run(`create table ${quoteSqlite(name)} (${ddl})`);
  }

  async dropTable(schema: string, table: string, _cascade: boolean): Promise<void> {
    this.assertSchema(schema);
    this.assertTable(table);
    this.run(`drop table ${quoteSqlite(table)}`);
  }

  async renameTable(schema: string, table: string, newName: string): Promise<void> {
    this.assertSchema(schema);
    this.assertTable(table);
    assertIdent(newName, 'table');
    this.run(`alter table ${quoteSqlite(table)} rename to ${quoteSqlite(newName)}`);
  }

  async truncateTable(schema: string, table: string, _cascade: boolean): Promise<void> {
    this.assertSchema(schema);
    this.assertTable(table);
    this.run(`delete from ${quoteSqlite(table)}`);
  }

  async addColumn(schema: string, table: string, column: ColumnInput): Promise<void> {
    this.assertSchema(schema);
    this.assertTable(table);
    if (column.primaryKey) throw badRequest('SQLite cannot add a primary-key column');
    this.run(
      `alter table ${quoteSqlite(table)} add column ${columnDdl('sqlite', column, quoteSqlite)}`,
    );
  }

  async dropColumn(schema: string, table: string, column: string): Promise<void> {
    this.assertSchema(schema);
    this.assertTable(table);
    if (!this.columns(table).some((entry) => entry.name === column)) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${column}" not found` });
    }
    this.run(`alter table ${quoteSqlite(table)} drop column ${quoteSqlite(column)}`);
  }

  async renameColumn(
    schema: string,
    table: string,
    column: string,
    newName: string,
  ): Promise<void> {
    this.assertSchema(schema);
    this.assertTable(table);
    assertIdent(newName, 'column');
    if (!this.columns(table).some((entry) => entry.name === column)) {
      throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${column}" not found` });
    }
    this.run(
      `alter table ${quoteSqlite(table)} rename column ${quoteSqlite(column)} to ${quoteSqlite(newName)}`,
    );
  }

  async query(sql: string, readOnly: boolean): Promise<QueryOutput> {
    const started = performance.now();
    try {
      if (readOnly) this.db.run('pragma query_only = on');
      try {
        const statement = this.db.query(sql);
        const rows = statement.all() as Record<string, unknown>[];
        const columns = rows[0] ? Object.keys(rows[0]) : statement.columnNames;
        return {
          columns,
          rows: rows.slice(0, MAX_QUERY_ROWS).map(jsonSafeRow),
          rowCount: rows.length,
          command: sql.trim().split(/\s+/)[0]?.toUpperCase() ?? '',
          durationMs: Math.round(performance.now() - started),
        };
      } finally {
        if (readOnly) this.db.run('pragma query_only = off');
      }
    } catch (error) {
      throw engineError(error);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Driver factory + cache                                              */
/* ------------------------------------------------------------------ */

export function createDriver(config: ConnectionConfig): Driver {
  switch (config.engine) {
    case 'postgres':
      return new PostgresDriver(
        new Pool({
          host: config.host ?? '127.0.0.1',
          port: config.port ?? 5432,
          database: config.database ?? 'postgres',
          user: config.username ?? undefined,
          password: config.password ?? undefined,
          ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
          max: 5,
          connectionTimeoutMillis: 10_000,
        }),
        true,
      );
    case 'mysql':
      return new MysqlDriver(
        mysql.createPool({
          host: config.host ?? '127.0.0.1',
          port: config.port ?? 3306,
          database: config.database ?? undefined,
          user: config.username ?? undefined,
          password: config.password ?? undefined,
          ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
          connectionLimit: 5,
          connectTimeout: 10_000,
          multipleStatements: true,
        }),
      );
    case 'sqlite':
      if (!config.filePath) throw badRequest('SQLite connection needs a file path');
      return new SqliteDriver(config.filePath);
  }
}

let builtinDriver: PostgresDriver | undefined;

export function builtinPostgresDriver(): Driver {
  const poolInstance = getPool();
  if (!poolInstance) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'DATABASE_URL is not configured',
    });
  }
  builtinDriver ??= new PostgresDriver(poolInstance, false);
  return builtinDriver;
}

const driverCache = new Map<string, Driver>();

export function cachedDriver(key: string, config: ConnectionConfig): Driver {
  const existing = driverCache.get(key);
  if (existing) return existing;
  const driver = createDriver(config);
  driverCache.set(key, driver);
  return driver;
}

export async function evictDriver(keyPrefix: string): Promise<void> {
  for (const [key, driver] of driverCache) {
    if (key.startsWith(keyPrefix)) {
      driverCache.delete(key);
      await driver.close().catch(() => undefined);
    }
  }
}
