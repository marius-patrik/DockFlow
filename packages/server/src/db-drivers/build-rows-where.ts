import type { RowFilterCondition } from '@dockflow/client/lib/panel-ux/row-filter-condition';
import { badRequest } from './bad-request';
import { likePattern } from './like-pattern';

export interface RowsWhereDialect {
  quote: (identifier: string) => string;
  /** Placeholder for the parameter at this 1-based position. */
  placeholder: (position: number) => string;
  /** SQL expression rendering a quoted column as text. */
  textCast: (quotedColumn: string) => string;
  likeOperator: string;
  escapeClause: string;
}

/**
 * Build the WHERE clause for a grid page: the free-text all-columns
 * filter, structured filter-builder conditions and an optional raw
 * WHERE fragment, combined with AND. Condition columns are validated
 * against the table's real columns and every value is a bound
 * parameter; the raw fragment is parenthesised and may not contain a
 * statement separator. Callers gate raw WHERE on the built-in
 * database, where a subquery could reach app-internal tables.
 */
export function buildRowsWhere(
  input: {
    columns: readonly string[];
    filter?: string | undefined;
    conditions?: readonly RowFilterCondition[] | undefined;
    rawWhere?: string | undefined;
  },
  dialect: RowsWhereDialect,
): { where: string; params: unknown[] } {
  const params: unknown[] = [];
  const clauses: string[] = [];
  const bind = (value: unknown): string => {
    params.push(value);
    return dialect.placeholder(params.length);
  };

  if (input.filter?.trim()) {
    const pattern = likePattern(input.filter.trim());
    clauses.push(
      `(${input.columns
        .map(
          (column) =>
            `${dialect.textCast(dialect.quote(column))} ${dialect.likeOperator} ${bind(pattern)} ${dialect.escapeClause}`,
        )
        .join(' or ')})`,
    );
  }

  for (const condition of input.conditions ?? []) {
    if (!input.columns.includes(condition.column)) {
      throw badRequest(`Unknown filter column "${condition.column}"`);
    }
    const column = dialect.quote(condition.column);
    const text = dialect.textCast(column);
    const value = condition.value ?? '';
    switch (condition.operator) {
      case 'is-null':
        clauses.push(`${column} is null`);
        break;
      case 'is-not-null':
        clauses.push(`${column} is not null`);
        break;
      case 'contains':
        clauses.push(
          `${text} ${dialect.likeOperator} ${bind(likePattern(value))} ${dialect.escapeClause}`,
        );
        break;
      case 'starts-with':
        clauses.push(
          `${text} ${dialect.likeOperator} ${bind(`${likePattern(value).slice(1)}`)} ${dialect.escapeClause}`,
        );
        break;
      case 'equals':
        clauses.push(`${text} = ${bind(value)}`);
        break;
      case 'not-equals':
        clauses.push(`(${column} is null or ${text} <> ${bind(value)})`);
        break;
      case 'greater-than':
        clauses.push(`${text} > ${bind(value)}`);
        break;
      case 'less-than':
        clauses.push(`${text} < ${bind(value)}`);
        break;
    }
  }

  const rawWhere = input.rawWhere?.trim();
  if (rawWhere) {
    if (rawWhere.includes(';')) {
      throw badRequest('Raw WHERE must be a single condition without ";"');
    }
    clauses.push(`(${rawWhere})`);
  }

  return { where: clauses.length > 0 ? ` where ${clauses.join(' and ')}` : '', params };
}
