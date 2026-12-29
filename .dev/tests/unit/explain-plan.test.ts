import { describe, expect, test } from 'bun:test';
import { explainPlanSql } from '../../../packages/client/src/lib/panel-ux/explain-plan-sql';
import { parseExplainPlan } from '../../../packages/client/src/lib/panel-ux/parse-explain-plan';

describe('explainPlanSql', () => {
  test('builds per-engine explain without executing', () => {
    expect(explainPlanSql('select 1;', 'postgres')).toBe('EXPLAIN (FORMAT JSON) select 1');
    expect(explainPlanSql('delete from t where id = 1', 'mysql')).toBe(
      'EXPLAIN FORMAT=JSON delete from t where id = 1',
    );
    expect(explainPlanSql('select 1', 'sqlite')).toBe('EXPLAIN QUERY PLAN select 1');
  });

  test('semicolons inside literals stay one statement', () => {
    expect(explainPlanSql("select ';'", 'postgres')).toBe("EXPLAIN (FORMAT JSON) select ';'");
  });

  test('multi-statement and already-explain input return null', () => {
    expect(explainPlanSql('select 1; select 2', 'postgres')).toBeNull();
    expect(explainPlanSql('EXPLAIN select 1', 'postgres')).toBeNull();
    expect(explainPlanSql('   ', 'sqlite')).toBeNull();
  });
});

describe('parseExplainPlan', () => {
  test('postgres JSON plan becomes a nested tree with cost and rows', () => {
    const nodes = parseExplainPlan(
      ['QUERY PLAN'],
      [
        {
          'QUERY PLAN': [
            {
              Plan: {
                'Node Type': 'Nested Loop',
                'Total Cost': 12.5,
                'Plan Rows': 3,
                Plans: [
                  {
                    'Node Type': 'Seq Scan',
                    'Relation Name': 'users',
                    Filter: '(id > 1)',
                    'Total Cost': 10,
                    'Plan Rows': 3,
                  },
                ],
              },
            },
          ],
        },
      ],
    );
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.label).toBe('Nested Loop');
    expect(nodes[0]?.cost).toBe(12.5);
    expect(nodes[0]?.children[0]?.label).toBe('Seq Scan');
    expect(nodes[0]?.children[0]?.detail).toContain('users');
    expect(nodes[0]?.children[0]?.rows).toBe(3);
  });

  test('sqlite query plan nests by parent id', () => {
    const nodes = parseExplainPlan(
      ['id', 'parent', 'notused', 'detail'],
      [
        { id: 2, parent: 0, notused: 0, detail: 'SCAN users' },
        { id: 5, parent: 2, notused: 0, detail: 'USE TEMP B-TREE FOR ORDER BY' },
      ],
    );
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.label).toBe('SCAN users');
    expect(nodes[0]?.children[0]?.label).toBe('USE TEMP B-TREE FOR ORDER BY');
  });

  test('unknown shapes render as flat lines', () => {
    const nodes = parseExplainPlan(['plan'], [{ plan: 'Seq Scan on t' }]);
    expect(nodes[0]?.label).toBe('Seq Scan on t');
  });
});
