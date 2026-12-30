import { Database } from 'bun:sqlite';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { countSqlStatements } from '../sql/count-sql-statements';
import { stripSqlStringsAndComments } from '../sql/strip-sql-strings-and-comments';
import { assertIdent } from './assert-ident';
import { badRequest } from './bad-request';
import { buildRowsWhere } from './build-rows-where';
import { checkedValues } from './checked-values';
import { columnDdl } from './column-ddl';
import { MAX_QUERY_ROWS } from './driver-limits';
import type {
  ColumnInput,
  ColumnMeta,
  Driver,
  QueryOptions,
  QueryOutput,
  RowsInput,
} from './driver-types';
import { engineError } from './engine-error';
import { jsonSafeRow } from './json-safe-row';
import { pkNames } from './pk-names';
import { quoteSqlite } from './quote-sqlite-identifier';
import { resolveSqlitePath } from './resolve-sqlite-path';

export class SqliteDriver implements Driver {
  engine = 'sqlite' as const;
  private db: Database;
  private resolvedPath: string;
  constructor(filePath: string) {
    this.resolvedPath = resolveSqlitePath(filePath);
    this.db = new Database(this.resolvedPath, { create: true });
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
        } catch (error) {
          ignoreCaughtError('tables in sqlite driver', error, 'row estimate is optional metadata');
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
    const { where, params } = buildRowsWhere(
      { columns: columns.map((column) => column.name), ...input },
      {
        quote: quoteSqlite,
        placeholder: () => '?',
        textCast: (quoted) => `cast(${quoted} as text)`,
        likeOperator: 'like',
        escapeClause: "escape '\\'",
      },
    );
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
    return { row: jsonSafeRow(rows[0] ?? {}) };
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

  async query(sql: string, readOnly: boolean, _options?: QueryOptions): Promise<QueryOutput> {
    const started = performance.now();
    try {
      // bun:sqlite prepares only the first statement and silently
      // ignores the rest; refuse multi-statement input outright instead
      // of pretending it ran (and so `pragma query_only=off; delete …`
      // can never be smuggled past read-only mode).
      if (countSqlStatements(sql) > 1) {
        throw badRequest(
          'SQLite console runs a single SQL statement at a time; split multiple statements',
        );
      }
      // ATTACH would reach arbitrary SQLite files outside data/, and
      // load_extension loads native code; neither belongs in the console.
      const stripped = stripSqlStringsAndComments(sql).trim().toLowerCase();
      if (/^(attach|detach)\b/.test(stripped) || /\bload_extension\s*\(/.test(stripped)) {
        throw badRequest('ATTACH/DETACH and load_extension are not allowed in the SQL console');
      }
      // Read-only runs on a separate readonly connection: the engine
      // itself refuses writes (incl. via ATTACHed databases and
      // VACUUM INTO), and no pragma state can leak into the shared
      // write connection (code review 2026-12-27, critical #3).
      const db = readOnly ? new Database(this.resolvedPath, { readonly: true }) : this.db;
      try {
        if (readOnly) db.run('pragma query_only = on');
        const statement = db.query(sql);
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
        if (readOnly) db.close();
      }
    } catch (error) {
      throw engineError(error);
    }
  }
}
