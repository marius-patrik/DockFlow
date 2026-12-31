import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  NODE_COMMENTS_TAGS_RLS_POLICIES,
  NODE_COMMENTS_TAGS_RLS_SQL,
} from '../../../packages/server/src/db/node-comments-tags-rls-sql';
import { nodeComments, nodeTags, tags } from '../../../packages/server/src/db/schema';
import {
  combineNodeCapabilities,
  nodeCapabilityAllows,
  workspaceRoleCapability,
} from '../../../packages/server/src/node-access';
import {
  normalizeCommentBody,
  normalizeTagColor,
  normalizeTagName,
} from '../../../packages/server/src/node-comments-tags';

/**
 * Node comments + tags (database.md §1, migration 0067): schema shape
 * (node FKs, canonical tag names, join PK), the single permission
 * check's capability algebra, input normalisation, and the migration
 * carrying the RLS verbatim from the convergence module.
 * Live-Postgres proof (threading, tagging, capability resolution
 * through membership/share paths, CHECK refusals, cascades) is in
 * `.dev/scripts/db-wiring-smoke.ts`.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0067_node-comments-tags.sql'),
  'utf8',
);
const parsedPolicies = (sql: string) =>
  [...sql.matchAll(/create policy (\w+)/gi)].map((match) => match[1]!);
const parsedTables = (sql: string) =>
  [...sql.matchAll(/CREATE TABLE "(\w+)"/g)].map((match) => match[1]!);
const parsedForeignKeys = (sql: string) =>
  [
    ...sql.matchAll(
      /ADD CONSTRAINT "([^"]+)" FOREIGN KEY \("([^"]+)"\) REFERENCES "([^"]+)"\."([^"]+)"\("([^"]+)"\) ON DELETE (cascade|set null|set default|restrict|no action)/g,
    ),
  ].map((match) => ({
    name: match[1],
    column: match[2],
    referencedSchema: match[3],
    referencedTable: match[4],
    referencedColumn: match[5],
    onDelete: match[6],
  }));

describe('single node permission check (§1)', () => {
  test('workspace roles map to capabilities', () => {
    expect(workspaceRoleCapability('owner')).toBe('owner');
    expect(workspaceRoleCapability('admin')).toBe('editor');
    expect(workspaceRoleCapability('member')).toBe('editor');
    expect(workspaceRoleCapability(null)).toBeNull();
  });

  test('strongest path wins across owner, membership and share', () => {
    expect(combineNodeCapabilities([null, 'viewer', null])).toBe('viewer');
    expect(combineNodeCapabilities(['viewer', 'editor'])).toBe('editor');
    expect(combineNodeCapabilities([null, undefined])).toBeNull();
    expect(combineNodeCapabilities(['commenter', 'owner'])).toBe('owner');
  });

  test('actions gate on capability rank', () => {
    expect(nodeCapabilityAllows('viewer', 'read')).toBe(true);
    expect(nodeCapabilityAllows('viewer', 'comment')).toBe(false);
    expect(nodeCapabilityAllows('commenter', 'comment')).toBe(true);
    expect(nodeCapabilityAllows('commenter', 'tag')).toBe(false);
    expect(nodeCapabilityAllows('editor', 'tag')).toBe(true);
    expect(nodeCapabilityAllows('editor', 'share')).toBe(false);
    expect(nodeCapabilityAllows('owner', 'share')).toBe(true);
    expect(nodeCapabilityAllows(null, 'read')).toBe(false);
  });
});

describe('comment/tag input normalisation (§1)', () => {
  test('comment bodies trim and refuse empty or oversized', () => {
    expect(normalizeCommentBody('  hello  ')).toBe('hello');
    expect(() => normalizeCommentBody('   ')).toThrow('must not be empty');
    expect(() => normalizeCommentBody('x'.repeat(10_001))).toThrow('exceeds');
  });

  test('tag names canonicalise to trimmed lowercase single-spaced', () => {
    expect(normalizeTagName('  Release   Notes ')).toBe('release notes');
    expect(normalizeTagName('URGENT')).toBe('urgent');
    expect(() => normalizeTagName('  ')).toThrow('must not be empty');
    expect(() => normalizeTagName('x'.repeat(81))).toThrow('exceeds');
  });

  test('tag colours are #rrggbb or null', () => {
    expect(normalizeTagColor('#A1B2C3')).toBe('#a1b2c3');
    expect(normalizeTagColor(null)).toBeNull();
    expect(normalizeTagColor(undefined)).toBeNull();
    expect(() => normalizeTagColor('red')).toThrow('#rrggbb');
  });
});

describe('node comments/tags schema shape (§1)', () => {
  test('node_comments: node/workspace/author/parent FKs, checks, workspace NOT NULL', () => {
    const config = getTableConfig(nodeComments);
    expect(config.foreignKeys).toHaveLength(5);
    expect(config.checks.map((c) => c.name).sort()).toEqual([
      'node_comments_body_nonempty',
      'node_comments_not_own_parent',
      'node_comments_source',
    ]);
    const workspace = config.columns.find((c) => c.name === 'workspace_id');
    expect(workspace?.notNull).toBe(true);
    const uniques = config.indexes.filter((i) => i.config.unique);
    expect(uniques.map((i) => i.config.name).sort()).toEqual([
      'node_comments_node_id_id_idx',
      'node_comments_source_key_idx',
    ]);
  });

  test('tags: one live canonical name per workspace', () => {
    const config = getTableConfig(tags);
    expect(config.checks.map((c) => c.name).sort()).toEqual([
      'tags_color_hex',
      'tags_name_canonical',
    ]);
    const uniques = config.indexes.filter((i) => i.config.unique);
    expect(uniques.map((i) => i.config.name)).toEqual(['tags_live_workspace_name_idx']);
    expect(uniques[0]?.config.where).toBeDefined();
  });

  test('node_tags: composite PK join with node/tag/workspace FKs', () => {
    const config = getTableConfig(nodeTags);
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['node_id', 'tag_id']);
    expect(config.foreignKeys).toHaveLength(4);
  });
});

describe('migration 0067 carries RLS verbatim', () => {
  test('all eight RLS policies ride the migration and the module', () => {
    expect(NODE_COMMENTS_TAGS_RLS_POLICIES).toHaveLength(8);
    expect(parsedPolicies(NODE_COMMENTS_TAGS_RLS_SQL)).toEqual([
      ...NODE_COMMENTS_TAGS_RLS_POLICIES,
    ]);
    expect(
      parsedPolicies(migration).filter((policy) =>
        NODE_COMMENTS_TAGS_RLS_POLICIES.includes(policy),
      ),
    ).toEqual([...NODE_COMMENTS_TAGS_RLS_POLICIES]);
    expect(migration.split(NODE_COMMENTS_TAGS_RLS_SQL.trim())).toHaveLength(2);
  });

  test('migration creates the three tables FKd to nodes', () => {
    expect(parsedTables(migration).sort()).toEqual(['node_comments', 'node_tags', 'tags']);
    expect(parsedForeignKeys(migration)).toContainEqual({
      name: 'node_comments_node_id_nodes_id_fk',
      column: 'node_id',
      referencedSchema: 'app',
      referencedTable: 'nodes',
      referencedColumn: 'id',
      onDelete: 'cascade',
    });
    expect(parsedForeignKeys(migration)).toContainEqual({
      name: 'node_tags_node_id_nodes_id_fk',
      column: 'node_id',
      referencedSchema: 'app',
      referencedTable: 'nodes',
      referencedColumn: 'id',
      onDelete: 'cascade',
    });
  });
});
