import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { nodes } from '../../../packages/client/src/db/nodes-schema';
import { NODE_SIBLING_DEDUPE_SQL } from '../../../packages/server/src/db/node-sibling-dedupe-sql';
import { allocateNodeSiblingName } from '../../../packages/server/src/node-sibling-name';

/**
 * Unique live sibling names (database.md §1/§11, migration 0051):
 * the allocator writers use, the partial unique index shape in the
 * schema, and the migration carrying dedupe-then-unique to existing
 * data. Live-Postgres proof (duplicate refused, allocator suffixes,
 * move/restore conflicts) is in `.dev/scripts/db-wiring-smoke.ts`.
 */

describe('sibling name allocation (§1)', () => {
  test('free name is kept verbatim, case-insensitively', () => {
    expect(allocateNodeSiblingName(new Set(), 'Budget')).toBe('Budget');
    expect(allocateNodeSiblingName(new Set(['other']), 'Budget')).toBe('Budget');
  });

  test('taken name takes the first free suffix', () => {
    expect(allocateNodeSiblingName(new Set(['budget']), 'Budget')).toBe('Budget (2)');
    expect(allocateNodeSiblingName(new Set(['budget', 'budget (2)']), 'BUDGET')).toBe('BUDGET (3)');
    expect(allocateNodeSiblingName(new Set(['budget', 'budget (3)']), 'Budget')).toBe('Budget (2)');
  });

  test('empty name allocates from Untitled', () => {
    expect(allocateNodeSiblingName(new Set(), '')).toBe('Untitled');
    expect(allocateNodeSiblingName(new Set(['untitled']), '  ')).toBe('Untitled (2)');
  });

  test('measured allocation counts over a crowded scope', () => {
    const taken = new Set(['flow']);
    const allocated: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const name = allocateNodeSiblingName(taken, 'Flow');
      allocated.push(name);
      taken.add(name.toLowerCase());
    }
    expect(allocated).toEqual(['Flow (2)', 'Flow (3)', 'Flow (4)', 'Flow (5)', 'Flow (6)']);
    expect(taken.size).toBe(6);
  });
});

describe('nodes_live_parent_lower_name_idx schema shape (§1)', () => {
  test('partial unique index over owner, coalesced parent, lower(name)', () => {
    const idx = getTableConfig(nodes).indexes.find(
      (i) => i.config.name === 'nodes_live_parent_lower_name_idx',
    );
    expect(idx).toBeDefined();
    expect(idx?.config.unique).toBe(true);
    expect(idx?.config.where).toBeDefined();
    expect(idx?.config.columns).toHaveLength(3);
    expect((idx?.config.columns[0] as { name?: string } | undefined)?.name).toBe('owner_id');
  });
});

describe('migration 0051 carries dedupe before the unique index', () => {
  const sql = readFileSync(
    path.join(
      import.meta.dir,
      '../../../packages/server/src/db/migrations/0051_nodes-live-sibling-unique.sql',
    ),
    'utf8',
  );

  test('dedupe text is verbatim the shared db:push SQL', () => {
    expect(sql.split(NODE_SIBLING_DEDUPE_SQL)).toHaveLength(2);
  });

  test('statement order: dedupe, drop lookup index, create partial unique', () => {
    const dedupeAt = sql.indexOf('row_number() OVER');
    const dropAt = sql.indexOf('DROP INDEX IF EXISTS "nodes_live_parent_lower_name_idx"');
    const createAt = sql.indexOf('CREATE UNIQUE INDEX "nodes_live_parent_lower_name_idx"');
    expect(dedupeAt).toBeGreaterThan(-1);
    expect(dropAt).toBeGreaterThan(dedupeAt);
    expect(createAt).toBeGreaterThan(dropAt);
    const createStatement = sql
      .split('--> statement-breakpoint')
      .find((statement) => statement.includes('CREATE UNIQUE INDEX'));
    expect(
      createStatement?.includes(
        `coalesce("parent_id", '00000000-0000-0000-0000-000000000000'::uuid), lower("name")`,
      ),
    ).toBe(true);
    expect(createStatement?.includes('WHERE "nodes"."deleted_at" is null')).toBe(true);
  });

  test('journal registers 0051 after 0050', () => {
    const journal = JSON.parse(
      readFileSync(
        path.join(import.meta.dir, '../../../packages/server/src/db/migrations/meta/_journal.json'),
        'utf8',
      ),
    ) as { entries: Array<{ idx: number; tag: string }> };
    const tags = journal.entries.map((entry) => entry.tag);
    expect(tags.indexOf('0051_nodes-live-sibling-unique')).toBe(
      tags.indexOf('0050_chat_sender_uuidv7_contract') + 1,
    );
    expect(journal.entries[51]).toMatchObject({
      idx: 51,
      tag: '0051_nodes-live-sibling-unique',
    });
  });
});
