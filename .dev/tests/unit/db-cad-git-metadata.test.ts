import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { extractCadProjectMetadata } from '../../../packages/server/src/cad-project-metadata';
import {
  METADATA_RLS_POLICIES,
  METADATA_RLS_SQL,
} from '../../../packages/server/src/db/metadata-rls-sql';
import {
  cadProjects,
  fileVersions,
  gitRefs,
  gitRepos,
  mediaDerivatives,
} from '../../../packages/server/src/db/schema';
import { parseGitForEachRef } from '../../../packages/server/src/git-repo-mirror';

/**
 * CAD/git metadata tables (database.md §1, PLAN row 17, migration
 * 0053): extraction + ref parsing behaviour, schema shape (node-keyed
 * subtypes, bbox/oid checks), and the migration carrying the RLS
 * convergence SQL verbatim. Live-Postgres proof is in
 * `.dev/scripts/db-wiring-smoke.ts`.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0071_cad-git-metadata.sql'),
  'utf8',
);

describe('CAD metadata extraction (§1)', () => {
  test('units/project/folder/feature count come from the document', () => {
    const metadata = extractCadProjectMetadata({
      version: 1,
      units: 'mm',
      features: [{}, {}, {}],
      documentMeta: {
        project: 'Bracket',
        folder: 'Parts',
        settings: { displayUnit: 'in' },
      },
    });
    expect(metadata).toEqual({
      units: 'in',
      sceneVersion: 1,
      featureCount: 3,
      project: 'Bracket',
      folder: 'Parts',
      bbox: null,
    });
  });

  test('bbox extracts only when complete and ordered; junk falls back', () => {
    expect(extractCadProjectMetadata({ bbox: { min: [0, 0, 0], max: [10, 5, 2] } }).bbox).toEqual({
      min: [0, 0, 0],
      max: [10, 5, 2],
    });
    expect(
      extractCadProjectMetadata({ bbox: { min: [10, 0, 0], max: [0, 5, 2] } }).bbox,
    ).toBeNull();
    expect(extractCadProjectMetadata({ bbox: { min: [0, 0], max: [1, 1, 1] } }).bbox).toBeNull();
    expect(extractCadProjectMetadata(null).units).toBe('mm');
    expect(extractCadProjectMetadata({ units: 'furlong' }).units).toBe('mm');
  });
});

describe('git ref parsing (§1)', () => {
  test('for-each-ref output parses to name/oid/kind, malformed lines skip', () => {
    const oid = 'a'.repeat(40);
    const refs = parseGitForEachRef(
      [
        `refs/heads/dev\0${oid}`,
        `refs/tags/v1\0${'b'.repeat(40)}`,
        `refs/remotes/origin/dev\0${'c'.repeat(40)}`,
        'garbage line',
        `refs/heads/broken\0not-an-oid`,
        '',
      ].join('\n'),
    );
    expect(refs).toEqual([
      { name: 'refs/heads/dev', oid, kind: 'branch' },
      { name: 'refs/tags/v1', oid: 'b'.repeat(40), kind: 'tag' },
      { name: 'refs/remotes/origin/dev', oid: 'c'.repeat(40), kind: 'remote' },
    ]);
  });
});

describe('metadata schema shape (§1)', () => {
  test('cad_projects is node-keyed with bbox completeness checks', () => {
    const config = getTableConfig(cadProjects);
    expect(config.columns.find((c) => c.name === 'node_id')?.primary).toBe(true);
    expect(config.checks.map((c) => c.name).sort()).toEqual([
      'cad_projects_bbox_complete',
      'cad_projects_bbox_ordered',
      'cad_projects_feature_count_nonnegative',
      'cad_projects_scene_version_positive',
      'cad_projects_units',
    ]);
    expect(config.foreignKeys).toHaveLength(3);
  });

  test('git_repos/git_refs carry workspace + oid checks', () => {
    const repos = getTableConfig(gitRepos);
    expect(repos.columns.find((c) => c.name === 'workspace_id')?.notNull).toBe(true);
    expect(repos.indexes.filter((i) => i.config.unique).map((i) => i.config.name)).toEqual([
      'git_repos_owner_repo_idx',
    ]);
    const refs = getTableConfig(gitRefs);
    expect(refs.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['repo_node_id', 'name']);
    expect(refs.columns.find((c) => c.name === 'workspace_id')?.notNull).toBe(true);
    expect(refs.checks.map((c) => c.name).sort()).toEqual([
      'git_refs_kind',
      'git_refs_name_nonempty',
      'git_refs_oid_hex',
    ]);
  });
});

describe('migration 0071 carries RLS verbatim', () => {
  test('RLS convergence SQL appears exactly once', () => {
    expect(migration.split(METADATA_RLS_SQL.trim())).toHaveLength(2);
    expect(METADATA_RLS_POLICIES).toHaveLength(3);
    for (const policy of METADATA_RLS_POLICIES) expect(migration).toContain(policy);
  });

  test('updated_at triggers for all three tables ride the migration', () => {
    for (const table of ['cad_projects', 'git_refs', 'git_repos']) {
      expect(migration).toContain(`CREATE TRIGGER ${table}_set_updated_at`);
    }
  });
});

describe('files domain FKs (§1, PLAN row 19)', () => {
  test('file_versions and media_derivatives FK to nodes and workspaces', () => {
    for (const table of [fileVersions, mediaDerivatives]) {
      const config = getTableConfig(table);
      const fkNames = config.foreignKeys.map((fk) => fk.getName()).sort();
      expect(fkNames).toContain(`${config.name}_node_id_nodes_id_fk`);
      expect(fkNames).toContain(`${config.name}_workspace_id_workspaces_id_fk`);
      const nodeFk = config.foreignKeys.find((fk) => fk.getName().includes('_node_id_'));
      const workspaceFk = config.foreignKeys.find((fk) => fk.getName().includes('_workspace_id_'));
      expect(nodeFk?.onDelete).toBe('cascade');
      expect(workspaceFk?.onDelete).toBe('cascade');
    }
  });

  test('migration 0072 recovers orphan nodes before adding FKs', () => {
    const sql = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0072_file-versions-node-fks.sql'),
      'utf8',
    );
    const recover = sql.indexOf('recovered-');
    const addFk = sql.indexOf('file_versions_node_id_nodes_id_fk');
    expect(recover).toBeGreaterThan(0);
    expect(addFk).toBeGreaterThan(recover);
    // 3 adds: media_derivatives node FK already landed in 0066.
    expect(sql.split('ADD CONSTRAINT')).toHaveLength(4);
  });
});
