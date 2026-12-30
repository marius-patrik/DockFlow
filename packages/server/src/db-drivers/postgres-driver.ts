import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import type { Pool, QueryResult } from 'pg';
import { configuredRoleNames } from '../database/configured-role-names';
import { assertIdent } from './assert-ident';
import { badRequest } from './bad-request';
import { buildRowsWhere } from './build-rows-where';
import { checkedValues } from './checked-values';
import { columnDdl } from './column-ddl';
import { MAX_QUERY_ROWS, STATEMENT_TIMEOUT_MS } from './driver-limits';
import { type ColumnInput, type ColumnMeta, type Driver, type QueryOptions, type QueryOutput, type RowsInput } from './driver-types';
import { engineError } from './engine-error';
import { jsonSafeRow } from './json-safe-row';
import { pkNames } from './pk-names';
import { quotePg } from './quote-postgres-identifier';

/** Restricted role for raw SQL on the built-in database (see QueryOptions). */
function panelRole(): string {
  return configuredRoleNames(process.env).panel;
}

export class PostgresDriver implements Driver {
  engine = 'postgres' as const;
  private panelRoleReady: Promise<void> | undefined;
  constructor(
    private poolInstance: Pool,
    private owned: boolean,
  ) {}

  /**
   * Ensure the restricted panel role: NOLOGIN, no superuser or
   * replication/bypass privileges, DML on public tables/sequences, all
   * privileges revoked on app-internal tables.
   *
   * Under RLS enforcement the app connects as the non-owner app role
   * and cannot run this DDL, so a probe first checks whether host
   * provisioning (`bun run db:roles`) already left the panel role
   * ready — safe attributes, SET LOCAL ROLE reachable, internal
   * tables revoked, DML present — and skips DDL entirely. On a
   * legacy single-role install the DDL refresh still runs (covering
   * newly added internal tables before first use). Cached per
   * driver; a failure clears the cache so the next query retries.
   */
  private ensurePanelRole(internalTables: ReadonlySet<string>): Promise<void> {
    this.panelRoleReady ??= (async () => {
      const role = panelRole();
      if (await this.panelRoleIsReady(role, internalTables)) return;
      try {
        await this.refreshPanelRole(role, internalTables);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(
          `panel role ${role} is not provisioned and the app role cannot provision it (${message}); ` +
            'run `bun run db:roles -- --apply --write-env` on the host (.dev/ops/README.md § RLS enforcement)',
        );
      }
    })().catch((error: unknown) => {
      this.panelRoleReady = undefined;
      throw error;
    });
    return this.panelRoleReady;
  }

  private async panelRoleIsReady(
    role: string,
    internalTables: ReadonlySet<string>,
  ): Promise<boolean> {
    const { rows } = await this.q<{
      ready: boolean;
    }>(
      `select case when not exists (select from pg_roles where rolname = $1) then false else (
         exists (
           select from pg_roles
            where rolname = $1 and not rolcanlogin and not rolsuper
              and not rolbypassrls and not rolcreaterole and not rolcreatedb
              and not rolreplication
         )
         and (
           pg_has_role(current_user, $1, 'member')
           or exists (select from pg_roles where rolname = current_user and rolsuper)
         )
         and not exists (
           select from pg_class c
            where c.relnamespace in (select oid from pg_namespace where nspname in ('app','auth','system'))
              and c.relkind in ('r', 'p')
              and c.relname = any($2)
              and (
                has_table_privilege($1, c.oid, 'select')
                or has_table_privilege($1, c.oid, 'insert')
                or has_table_privilege($1, c.oid, 'update')
                or has_table_privilege($1, c.oid, 'delete')
              )
         )
         and not exists (
           select from pg_class c
            where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'p')
              and not (c.relname = any($2))
              and not (
                has_table_privilege($1, c.oid, 'select')
                and has_table_privilege($1, c.oid, 'insert')
                and has_table_privilege($1, c.oid, 'update')
                and has_table_privilege($1, c.oid, 'delete')
              )
         )
       ) end as ready`,
      [role, [...internalTables]],
    );
    return rows[0]?.ready ?? false;
  }

  private async refreshPanelRole(role: string, internalTables: ReadonlySet<string>): Promise<void> {
    const { rows: dbRows } = await this.q<{ name: string }>('select current_database() as name');
    const database = dbRows[0]?.name ?? 'postgres';
    await this.q(
      `do $$ begin
         if not exists (select from pg_roles where rolname = '${role}') then
           create role ${quotePg(role)} nologin;
         end if;
       end $$`,
    );
    await this.q(
      `alter role ${quotePg(role)} nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls`,
    );
    await this.q(`grant connect on database ${quotePg(database)} to ${quotePg(role)}`);
    await this.q(`grant usage on schema app to ${quotePg(role)}`);
    await this.q(
      `grant select, insert, update, delete on all tables in schema app to ${quotePg(role)}`,
    );
    await this.q(`grant usage, select, update on all sequences in schema app to ${quotePg(role)}`);
    await this.q(
      `alter default privileges in schema app
         grant select, insert, update, delete on tables to ${quotePg(role)}`,
    );
    await this.q(
      `alter default privileges in schema app
         grant usage, select, update on sequences to ${quotePg(role)}`,
    );
    const { rows: existing } = await this.q<{ schemaname: string; tablename: string }>(
      `select schemaname, tablename from pg_tables
        where schemaname in ('app', 'auth', 'system') and tablename = any($1)`,
      [[...internalTables]],
    );
    if (existing.length > 0) {
      const targets = existing
        .map((row) => `${quotePg(row.schemaname)}.${quotePg(row.tablename)}`)
        .join(', ');
      await this.q(`revoke all on table ${targets} from ${quotePg(role)}`);
    }
  }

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
    if (this.owned)
      await this.poolInstance.end().catch((error: unknown) => {
        ignoreCaughtError(
          'close in postgres driver',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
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
    const { where, params } = buildRowsWhere(
      { columns: columns.map((column) => column.name), ...input },
      {
        quote: quotePg,
        placeholder: (position) => `$${position}`,
        textCast: (quoted) => `${quoted}::text`,
        likeOperator: 'ilike',
        escapeClause: "escape '\\'",
      },
    );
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
    return { row: jsonSafeRow(rows[0] ?? {}) };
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

  async query(sql: string, readOnly: boolean, options?: QueryOptions): Promise<QueryOutput> {
    const started = performance.now();
    const hideInternal = options?.hideInternalTables;
    if (hideInternal) await this.ensurePanelRole(hideInternal);
    const client = await this.poolInstance.connect();
    try {
      // Panel queries name themselves in pg_stat_activity (§21):
      // application_name per surface, reset before the client returns
      // to the pool so no other surface inherits the label.
      await client.query(`select set_config('application_name', 'dockflow-panel', false)`);
      await client.query(`set statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
      let result: QueryResult | QueryResult[];
      if (readOnly || hideInternal) {
        // Single statement, engine-enforced: the extended protocol makes
        // Postgres itself reject multi-statement input ("cannot insert
        // multiple commands into a prepared statement"), so
        // `commit; delete …` cannot escape the read-only transaction or
        // the restricted role (code review 2026-12-27, critical #3).
        // The transaction is always rolled back in read-only mode and
        // committed in write mode; a lone COMMIT/ROLLBACK statement is
        // harmless because nothing can follow it in the same call.
        await client.query(readOnly ? 'begin read only' : 'begin');
        try {
          if (hideInternal) await client.query(`set local role ${quotePg(panelRole())}`);
          // queryMode is supported by pg at runtime but missing from
          // @types/pg's QueryConfig; it forces the extended protocol.
          result = await client.query({
            text: sql,
            queryMode: 'extended',
          } as { text: string });
          await client.query(readOnly ? 'rollback' : 'commit');
        } catch (error) {
          await client.query('rollback').catch((error: unknown) => {
            ignoreCaughtError(
              'query in postgres driver',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
          throw error;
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
      await client.query('reset statement_timeout').catch((error: unknown) => {
        ignoreCaughtError(
          'query in postgres driver',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
      await client.query('reset application_name').catch((error: unknown) => {
        ignoreCaughtError(
          'query in postgres driver',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
      client.release();
    }
  }
}
