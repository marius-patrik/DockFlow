import { describe, expect, test } from 'bun:test';
import { buildRowsWhere } from '../../../packages/server/src/db-drivers/build-rows-where';

const pg = {
  quote: (identifier: string) => `"${identifier}"`,
  placeholder: (position: number) => `$${position}`,
  textCast: (quoted: string) => `${quoted}::text`,
  likeOperator: 'ilike',
  escapeClause: "escape '\\'",
};
const columns = ['id', 'name', 'age'];

describe('buildRowsWhere', () => {
  test('no filters produce no WHERE clause', () => {
    expect(buildRowsWhere({ columns }, pg)).toEqual({ where: '', params: [] });
  });

  test('free-text filter searches every column with one bound pattern each', () => {
    const built = buildRowsWhere({ columns, filter: 'a%b' }, pg);
    expect(built.where).toBe(
      ` where ("id"::text ilike $1 escape '\\' or "name"::text ilike $2 escape '\\' or "age"::text ilike $3 escape '\\')`,
    );
    expect(built.params).toEqual(['%a\\%b%', '%a\\%b%', '%a\\%b%']);
  });

  test('conditions combine with AND and bind values in order', () => {
    const built = buildRowsWhere(
      {
        columns,
        conditions: [
          { column: 'name', operator: 'starts-with', value: 'Pra' },
          { column: 'age', operator: 'greater-than', value: '18' },
          { column: 'name', operator: 'is-not-null' },
        ],
      },
      pg,
    );
    expect(built.where).toBe(
      ` where "name"::text ilike $1 escape '\\' and "age"::text > $2 and "name" is not null`,
    );
    expect(built.params).toEqual(['Pra%', '18']);
  });

  test('equals, not-equals, contains and is-null render exact clauses', () => {
    const built = buildRowsWhere(
      {
        columns,
        conditions: [
          { column: 'id', operator: 'equals', value: '7' },
          { column: 'name', operator: 'not-equals', value: 'x' },
          { column: 'name', operator: 'contains', value: 'y_z' },
          { column: 'age', operator: 'is-null' },
        ],
      },
      pg,
    );
    expect(built.where).toContain('"id"::text = $1');
    expect(built.where).toContain('("name" is null or "name"::text <> $2)');
    expect(built.where).toContain(`"name"::text ilike $3 escape '\\'`);
    expect(built.where).toContain('"age" is null');
    expect(built.params).toEqual(['7', 'x', '%y\\_z%']);
  });

  test('raw WHERE is parenthesised and ANDed after conditions', () => {
    const built = buildRowsWhere(
      {
        columns,
        conditions: [{ column: 'age', operator: 'less-than', value: '99' }],
        rawWhere: "name <> '' or age is null",
      },
      pg,
    );
    expect(built.where).toBe(` where "age"::text < $1 and (name <> '' or age is null)`);
    expect(built.params).toEqual(['99']);
  });

  test('unknown condition column and multi-statement raw WHERE are refused by name', () => {
    expect(() =>
      buildRowsWhere({ columns, conditions: [{ column: 'secret', operator: 'equals' }] }, pg),
    ).toThrow('Unknown filter column "secret"');
    expect(() => buildRowsWhere({ columns, rawWhere: 'age > 1; drop table users' }, pg)).toThrow(
      'single condition',
    );
  });

  test('question-mark dialect binds positionally for mysql/sqlite', () => {
    const built = buildRowsWhere(
      { columns, conditions: [{ column: 'name', operator: 'equals', value: 'a' }] },
      {
        quote: (identifier) => `\`${identifier}\``,
        placeholder: () => '?',
        textCast: (quoted) => `cast(${quoted} as char)`,
        likeOperator: 'like',
        escapeClause: "escape '\\\\'",
      },
    );
    expect(built).toEqual({ where: ' where cast(`name` as char) = ?', params: ['a'] });
  });
});
