import { TRPCError } from '@trpc/server';
import type { Pool, PoolClient, QueryResult } from 'pg';
import { z } from 'zod';
import { getPool } from '../db';
import { protectedProcedure, t } from './procedure';

/**
 * Full database client backend. Auth-gated; identifiers are validated
 * against information_schema and always double-quoted, values are always
 * parameterised. The only raw-SQL surface is db.query, where readOnly mode
 * runs inside a READ ONLY transaction so Postgres itself rejects writes.
 */

const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_$]*$/;
const MAX_LIMIT = 500;
const MAX_QUERY_ROWS = 1000;
const STATEMENT_TIMEOUT_MS = 15_000;

const COLUMN_TYPES = [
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
] as const;

const columnInput = z.object({
  name: z.string().min(1).max(63),
  type: z.enum(COLUMN_TYPES),
  nullable: z.boolean().default(true),
  primaryKey: z.boolean().default(false),
  default: z.string().max(500).optional(),
});

function pool(): Pool {
  const found = getPool();
  if (!found) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'DATABASE_URL is not configured',
    });
  }
  return found;
}

/** Double-quote an identifier, escaping embedded quotes. */
function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function assertIdent(name: string, label: string): void {
  if (!IDENT_RE.test(name) || name.length > 63) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Invalid ${label} name: ${JSON.stringify(name)}`,
    });
  }
}

function pgError(error: unknown): TRPCError {
  const message = error instanceof Error ? error.message : String(error);
  return new TRPCError({ code: 'BAD_REQUEST', message });
}

async function query<R extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<R>> {
  try {
    return await pool().query<R>(text, params);
  } catch (error) {
    throw pgError(error);
  }
}

interface ColumnMeta {
  name: string;
  type: string;
  nullable: boolean;
  default: string | null;
  primaryKey: boolean;
  foreignKey: string | null;
}

async function assertSchema(schema: string): Promise<void> {
  assertIdent(schema, 'schema');
  const { rows } = await query(
    `select 1 from information_schema.schemata where schema_name = $1
       and schema_name not in ('pg_catalog', 'information_schema', 'pg_toast')`,
    [schema],
  );
  if (rows.length === 0) {
    throw new TRPCError({ code: 'NOT_FOUND', message: `Schema "${schema}" does not exist` });
  }
}

async function assertTable(schema: string, table: string): Promise<void> {
  await assertSchema(schema);
  assertIdent(table, 'table');
  const { rows } = await query(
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

async function tableColumns(schema: string, table: string): Promise<ColumnMeta[]> {
  const { rows } = await query<{
    name: string;
    type: string;
    nullable: boolean;
    default: string | null;
    primary_key: boolean;
    foreign_key: string | null;
  }>(
    `select c.column_name as name,
            case when c.data_type = 'USER-DEFINED' then c.udt_name
                 when c.data_type = 'ARRAY' then c.udt_name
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

/** Convert a pg value into something JSON/tRPC can carry. */
function jsonSafe(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (Buffer.isBuffer(value)) return `base64:${value.toString('base64')}`;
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

function jsonSafeRow(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, jsonSafe(value)]));
}

/** Validate value keys against real columns; return [columnNames, values]. */
function checkedValues(
  columns: ColumnMeta[],
  values: Record<string, unknown>,
): { names: string[]; params: unknown[] } {
  const known = new Set(columns.map((column) => column.name));
  const names = Object.keys(values);
  for (const name of names) {
    if (!known.has(name)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Unknown column "${name}"` });
    }
  }
  return {
    names,
    params: names.map((name) => {
      const value = values[name];
      // Objects/arrays go in as JSON text so jsonb/json columns accept them;
      // pg would otherwise turn JS arrays into Postgres array literals.
      return value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
    }),
  };
}

function pkWhere(
  columns: ColumnMeta[],
  pk: Record<string, unknown>,
): { clause: string; params: unknown[] } {
  const pkColumns = columns.filter((column) => column.primaryKey).map((column) => column.name);
  if (pkColumns.length === 0) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Table has no primary key; use the SQL tab to modify rows',
    });
  }
  const provided = Object.keys(pk).sort();
  if (JSON.stringify(provided) !== JSON.stringify([...pkColumns].sort())) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Primary key must be exactly: ${pkColumns.join(', ')}`,
    });
  }
  return {
    clause: pkColumns.map((name, index) => `${quoteIdent(name)} = $${index + 1}`).join(' and '),
    params: pkColumns.map((name) => pk[name]),
  };
}

function columnDdl(column: z.infer<typeof columnInput>): string {
  assertIdent(column.name, 'column');
  const parts = [quoteIdent(column.name), column.type];
  if (column.primaryKey) parts.push('primary key');
  else if (!column.nullable) parts.push('not null');
  if (column.default !== undefined && column.default.trim() !== '') {
    // Default is a SQL expression typed by the signed-in user in their own
    // database client; same trust level as the SQL tab.
    parts.push(`default ${column.default}`);
  }
  return parts.join(' ');
}

const schemaTable = z.object({ schema: z.string().min(1), table: z.string().min(1) });

export const databaseRouter = t.router({
  schemas: protectedProcedure.query(async () => {
    const { rows } = await query<{ schema_name: string }>(
      `select schema_name from information_schema.schemata
        where schema_name not in ('pg_catalog', 'information_schema', 'pg_toast')
        order by case when schema_name = 'public' then 0 else 1 end, schema_name`,
    );
    return { schemas: rows.map((row) => row.schema_name) };
  }),

  tables: protectedProcedure
    .input(z.object({ schema: z.string().min(1) }))
    .query(async ({ input }) => {
      await assertSchema(input.schema);
      const { rows } = await query<{
        name: string;
        type: string;
        row_estimate: string;
      }>(
        `select t.table_name as name,
                case when t.table_type = 'VIEW' then 'view' else 'table' end as type,
                coalesce(c.reltuples, 0)::bigint as row_estimate
           from information_schema.tables t
           left join pg_class c on c.relname = t.table_name
           left join pg_namespace n on n.oid = c.relnamespace and n.nspname = t.table_schema
          where t.table_schema = $1
          order by t.table_name`,
        [input.schema],
      );
      return {
        tables: rows.map((row) => ({
          name: row.name,
          type: row.type as 'table' | 'view',
          rowEstimate: Number(row.row_estimate),
        })),
      };
    }),

  table: protectedProcedure.input(schemaTable).query(async ({ input }) => {
    await assertTable(input.schema, input.table);
    const columns = await tableColumns(input.schema, input.table);
    const { rows: indexes } = await query<{ name: string; definition: string }>(
      `select indexname as name, indexdef as definition
         from pg_indexes where schemaname = $1 and tablename = $2 order by indexname`,
      [input.schema, input.table],
    );
    return { columns, indexes };
  }),

  rows: protectedProcedure
    .input(
      schemaTable.extend({
        limit: z.number().int().min(1).max(MAX_LIMIT).default(50),
        offset: z.number().int().min(0).default(0),
        orderBy: z.string().optional(),
        orderDir: z.enum(['asc', 'desc']).default('asc'),
        filter: z.string().max(500).optional(),
      }),
    )
    .query(async ({ input }) => {
      await assertTable(input.schema, input.table);
      const columns = await tableColumns(input.schema, input.table);
      const target = `${quoteIdent(input.schema)}.${quoteIdent(input.table)}`;
      const params: unknown[] = [];
      let where = '';
      const filter = input.filter?.trim();
      if (filter) {
        params.push(
          `%${filter.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`,
        );
        where = ` where (${columns
          .map((column) => `${quoteIdent(column.name)}::text ilike $1 escape '\\'`)
          .join(' or ')})`;
      }
      let order = '';
      if (input.orderBy) {
        if (!columns.some((column) => column.name === input.orderBy)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Unknown orderBy column "${input.orderBy}"`,
          });
        }
        order = ` order by ${quoteIdent(input.orderBy)} ${input.orderDir}`;
      }
      const totalResult = await query<{ total: string }>(
        `select count(*)::bigint as total from ${target}${where}`,
        params,
      );
      const { rows } = await query(
        `select * from ${target}${where}${order} limit $${params.length + 1} offset $${params.length + 2}`,
        [...params, input.limit, input.offset],
      );
      return {
        rows: rows.map(jsonSafeRow),
        total: Number(totalResult.rows[0]?.total ?? 0),
      };
    }),

  insertRow: protectedProcedure
    .input(schemaTable.extend({ values: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      const columns = await tableColumns(input.schema, input.table);
      const { names, params } = checkedValues(columns, input.values);
      const target = `${quoteIdent(input.schema)}.${quoteIdent(input.table)}`;
      const text =
        names.length === 0
          ? `insert into ${target} default values returning *`
          : `insert into ${target} (${names.map(quoteIdent).join(', ')})
             values (${names.map((_, index) => `$${index + 1}`).join(', ')}) returning *`;
      const { rows } = await query(text, params);
      return { row: jsonSafeRow(rows[0] ?? {}) };
    }),

  updateRow: protectedProcedure
    .input(
      schemaTable.extend({
        pk: z.record(z.string(), z.unknown()),
        values: z.record(z.string(), z.unknown()),
      }),
    )
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      const columns = await tableColumns(input.schema, input.table);
      const { names, params } = checkedValues(columns, input.values);
      if (names.length === 0) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No values to update' });
      }
      const pk = pkWhere(columns, input.pk);
      const sets = names
        .map((name, index) => `${quoteIdent(name)} = $${pk.params.length + index + 1}`)
        .join(', ');
      const { rows } = await query(
        `update ${quoteIdent(input.schema)}.${quoteIdent(input.table)}
            set ${sets} where ${pk.clause} returning *`,
        [...pk.params, ...params],
      );
      if (rows.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Row not found for that primary key' });
      }
      return { row: jsonSafeRow(rows[0]) };
    }),

  deleteRow: protectedProcedure
    .input(schemaTable.extend({ pk: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      const columns = await tableColumns(input.schema, input.table);
      const pk = pkWhere(columns, input.pk);
      const result = await query(
        `delete from ${quoteIdent(input.schema)}.${quoteIdent(input.table)} where ${pk.clause}`,
        pk.params,
      );
      return { deleted: result.rowCount ?? 0 };
    }),

  createTable: protectedProcedure
    .input(
      z.object({
        schema: z.string().min(1),
        name: z.string().min(1).max(63),
        columns: z.array(columnInput).min(1).max(100),
      }),
    )
    .mutation(async ({ input }) => {
      await assertSchema(input.schema);
      assertIdent(input.name, 'table');
      const ddl = input.columns.map(columnDdl).join(', ');
      await query(`create table ${quoteIdent(input.schema)}.${quoteIdent(input.name)} (${ddl})`);
      return { ok: true as const };
    }),

  dropTable: protectedProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      await query(
        `drop table ${quoteIdent(input.schema)}.${quoteIdent(input.table)}${input.cascade ? ' cascade' : ''}`,
      );
      return { ok: true as const };
    }),

  renameTable: protectedProcedure
    .input(schemaTable.extend({ newName: z.string().min(1).max(63) }))
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      assertIdent(input.newName, 'table');
      await query(
        `alter table ${quoteIdent(input.schema)}.${quoteIdent(input.table)}
           rename to ${quoteIdent(input.newName)}`,
      );
      return { ok: true as const };
    }),

  truncateTable: protectedProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      await query(
        `truncate table ${quoteIdent(input.schema)}.${quoteIdent(input.table)}${input.cascade ? ' cascade' : ''}`,
      );
      return { ok: true as const };
    }),

  addColumn: protectedProcedure
    .input(schemaTable.extend({ column: columnInput }))
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      await query(
        `alter table ${quoteIdent(input.schema)}.${quoteIdent(input.table)}
           add column ${columnDdl(input.column)}`,
      );
      return { ok: true as const };
    }),

  dropColumn: protectedProcedure
    .input(schemaTable.extend({ column: z.string().min(1) }))
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      const columns = await tableColumns(input.schema, input.table);
      if (!columns.some((column) => column.name === input.column)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${input.column}" not found` });
      }
      await query(
        `alter table ${quoteIdent(input.schema)}.${quoteIdent(input.table)}
           drop column ${quoteIdent(input.column)}`,
      );
      return { ok: true as const };
    }),

  renameColumn: protectedProcedure
    .input(
      schemaTable.extend({
        column: z.string().min(1),
        newName: z.string().min(1).max(63),
      }),
    )
    .mutation(async ({ input }) => {
      await assertTable(input.schema, input.table);
      assertIdent(input.newName, 'column');
      const columns = await tableColumns(input.schema, input.table);
      if (!columns.some((column) => column.name === input.column)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Column "${input.column}" not found` });
      }
      await query(
        `alter table ${quoteIdent(input.schema)}.${quoteIdent(input.table)}
           rename column ${quoteIdent(input.column)} to ${quoteIdent(input.newName)}`,
      );
      return { ok: true as const };
    }),

  query: protectedProcedure
    .input(z.object({ sql: z.string().min(1).max(100_000), readOnly: z.boolean() }))
    .mutation(async ({ input }) => {
      const client: PoolClient = await pool().connect();
      const started = performance.now();
      try {
        await client.query(`set statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
        let result: QueryResult | QueryResult[];
        if (input.readOnly) {
          await client.query('begin read only');
          try {
            result = await client.query(input.sql);
          } finally {
            await client.query('rollback').catch(() => undefined);
          }
        } else {
          result = await client.query(input.sql);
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
        throw pgError(error);
      } finally {
        await client.query('reset statement_timeout').catch(() => undefined);
        client.release();
      }
    }),
});
