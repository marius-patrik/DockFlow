import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import mysql from 'mysql2/promise';
import { countSqlStatements } from '../sql/count-sql-statements';
import { assertIdent } from './assert-ident';
import { badRequest } from './bad-request';
import { buildRowsWhere } from './build-rows-where';
import { checkedValues } from './checked-values';
import { columnDdl } from './column-ddl';
import { MAX_QUERY_ROWS, STATEMENT_TIMEOUT_MS } from './driver-limits';
import type {
  ColumnInput,
  ColumnMeta,
  ConnectionConfig,
  Driver,
  QueryOptions,
  QueryOutput,
  RowsInput,
} from './driver-types';
import { engineError } from './engine-error';
import { jsonSafeRow } from './json-safe-row';
import { pkNames } from './pk-names';
import { quoteMysql } from './quote-mysql-identifier';

export class MysqlDriver implements Driver {
  engine = 'mysql' as const;
  constructor(
    private poolInstance: mysql.Pool,
    private config: ConnectionConfig,
  ) {}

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
    await this.poolInstance.end().catch((error: unknown) => {
      ignoreCaughtError(
        'close in mysql driver',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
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
    const { where, params } = buildRowsWhere(
      { columns: columns.map((column) => column.name), ...input },
      {
        quote: quoteMysql,
        placeholder: () => '?',
        textCast: (quoted) => `cast(${quoted} as char)`,
        likeOperator: 'like',
        escapeClause: "escape '\\\\'",
      },
    );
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
        const rows = await this.q(`select * from ${target} where ${quoteMysql(pk[0]!.name)} = ?`, [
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

  async query(sql: string, readOnly: boolean, _options?: QueryOptions): Promise<QueryOutput> {
    const started = performance.now();
    if (readOnly && countSqlStatements(sql) > 1) {
      throw badRequest(
        'Read-only mode allows a single SQL statement; turn read-only off to run multiple statements',
      );
    }
    // Read-only runs on a dedicated connection without
    // CLIENT_MULTI_STATEMENTS, so the server itself rejects
    // `commit; delete …` escaping the read-only transaction (code
    // review 2026-12-27, critical #3). A fresh connection also means
    // session state (USE, SET SESSION …) cannot persist into later
    // queries. Write mode keeps the pooled multi-statement connection.
    const readOnlyConnection = readOnly
      ? await mysql.createConnection(
          omitUndefined({
            host: this.config.host ?? '127.0.0.1',
            port: this.config.port ?? 3306,
            database: this.config.database ?? undefined,
            user: this.config.username ?? undefined,
            password: this.config.password ?? undefined,
            ssl: this.config.ssl ? { rejectUnauthorized: false } : undefined,
            connectTimeout: 10_000,
            multipleStatements: false,
          }),
        )
      : undefined;
    const connection = readOnlyConnection ?? (await this.poolInstance.getConnection());
    try {
      await connection
        .query(`set session max_execution_time = ${STATEMENT_TIMEOUT_MS}`)
        .catch((error: unknown) => {
          ignoreCaughtError(
            'query in mysql driver',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
      let result: unknown;
      let fields: mysql.FieldPacket[] | undefined;
      if (readOnly) {
        await connection.query('start transaction read only');
        try {
          [result, fields] = await connection.query(sql);
        } finally {
          await connection.query('rollback').catch((error: unknown) => {
            ignoreCaughtError(
              'query in mysql driver',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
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
      if (readOnlyConnection) {
        await readOnlyConnection.end().catch((error: unknown) => {
          ignoreCaughtError(
            'query in mysql driver',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
      } else {
        (connection as mysql.PoolConnection).release();
      }
    }
  }
}
