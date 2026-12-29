import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { browserDownloads, browserHistory } from '../../../packages/client/src/db/browser-schema';
import { clipboardItems } from '../../../packages/client/src/db/clipboard-schema';
import { keychainItems, keychainShares } from '../../../packages/client/src/db/keychain-schema';
import { pdfAnnotations } from '../../../packages/client/src/db/pdf-schema';
import { nodes } from '../../../packages/client/src/db/nodes-schema';
import { agentMessages } from '../../../packages/client/src/db/tables/agent-messages';
import { conversations } from '../../../packages/client/src/db/tables/conversations';
import { musicPodcastEpisodes } from '../../../packages/client/src/db/tables/music-podcast-episodes';
import { musicReports } from '../../../packages/client/src/db/tables/music-reports';
import { dbConnections } from '../../../packages/client/src/db/tables/db-connections';
import { musicAcquisitions } from '../../../packages/client/src/db/tables/music-acquisitions';
import { musicPlaylists } from '../../../packages/client/src/db/tables/music-playlists';
import { musicShares } from '../../../packages/client/src/db/tables/music-shares';
import { musicStations } from '../../../packages/client/src/db/tables/music-stations';
import { musicTracks } from '../../../packages/client/src/db/tables/music-tracks';
import { sshHosts } from '../../../packages/client/src/db/tables/ssh-hosts';
import { videoLibraryItems } from '../../../packages/client/src/db/tables/video-library-items';
import { workspaceInvites, workspaces } from '../../../packages/client/src/db/workspace-schema';
import { mapDbError } from '../../../packages/server/src/map-db-error';

/**
 * DB checklist §6/§12/§14/§23 (PLAN rows 10/12/13/15/17/19, issue #224):
 * natural-key uniques, status/kind + range CHECKs, partial/expression/
 * covering indexes, chat client_id idempotency, workspace kind/storage,
 * and SQLSTATE mapping — asserted on the real Drizzle table configs
 * and the checked-in migration that carries them to existing data.
 */

function indexOf(table: PgTable, name: string) {
  const idx = getTableConfig(table).indexes.find((i) => i.config.name === name);
  if (!idx) throw new Error(`${name} missing`);
  return idx.config;
}

function checkNames(table: PgTable): string[] {
  return getTableConfig(table).checks.map((c) => c.name);
}

function columnNames(table: PgTable, name: string): string[] {
  return indexOf(table, name).columns.map((c) => (c as { name?: string }).name ?? 'expression');
}

describe('natural-key unique indexes (§14)', () => {
  test('browser history (user_id, url), clipboard (user_id, hash)', () => {
    expect(indexOf(browserHistory, 'browser_history_user_url_unique').unique).toBe(true);
    expect(columnNames(browserHistory, 'browser_history_user_url_unique')).toEqual([
      'user_id',
      'url',
    ]);
    expect(indexOf(clipboardItems, 'clipboard_items_user_hash_unique').unique).toBe(true);
    expect(columnNames(clipboardItems, 'clipboard_items_user_hash_unique')).toEqual([
      'user_id',
      'hash',
    ]);
  });

  test('podcast episode (podcast_id, guid)', () => {
    expect(indexOf(musicPodcastEpisodes, 'music_podcast_episodes_podcast_guid_unique').unique).toBe(
      true,
    );
    expect(columnNames(musicPodcastEpisodes, 'music_podcast_episodes_podcast_guid_unique')).toEqual(
      ['podcast_id', 'guid'],
    );
  });

  test('station (user_id, source, external_id) is partial on non-empty external id', () => {
    const idx = indexOf(musicStations, 'music_stations_user_source_external_unique');
    expect(idx.unique).toBe(true);
    expect(idx.where).toBeDefined();
    expect(columnNames(musicStations, 'music_stations_user_source_external_unique')).toEqual([
      'user_id',
      'source',
      'external_id',
    ]);
  });

  test('chat idempotent send: partial unique (conversation_id, client_id) (§12)', () => {
    const idx = indexOf(agentMessages, 'chat_messages_conversation_client_idx');
    expect(idx.unique).toBe(true);
    expect(idx.where).toBeDefined();
    expect(columnNames(agentMessages, 'chat_messages_conversation_client_idx')).toEqual([
      'conversation_id',
      'client_id',
    ]);
  });
});

describe('CHECK constraints (§14)', () => {
  test('status/kind sets are closed in the schema', () => {
    expect(checkNames(conversations)).toContain('conversations_kind');
    expect(checkNames(browserDownloads)).toContain('browser_downloads_status');
    expect(checkNames(clipboardItems)).toContain('clipboard_items_kind');
    expect(checkNames(musicStations)).toContain('music_stations_source');
    expect(checkNames(workspaces)).toContain('workspaces_kind');
  });

  test('range and row-local rules', () => {
    expect(checkNames(browserHistory)).toContain('browser_history_visit_count_positive');
    expect(checkNames(browserDownloads)).toContain('browser_downloads_completed_after_created');
    expect(checkNames(musicPodcastEpisodes)).toContain('music_podcast_episodes_ranges');
    expect(checkNames(musicStations)).toContain('music_stations_ranges');
    expect(checkNames(musicReports)).toContain('music_reports_has_target');
    expect(checkNames(workspaces)).toContain('workspaces_storage_bytes_nonnegative');
  });

  test('workspace carries kind + storage_bytes (§23 sketch)', () => {
    const columns = getTableConfig(workspaces).columns.map((c) => c.name);
    expect(columns).toContain('kind');
    expect(columns).toContain('storage_bytes');
  });
});

describe('partial, expression and covering indexes (§6)', () => {
  test('live-row partial indexes exclude trashed rows', () => {
    expect(indexOf(nodes, 'nodes_live_parent_updated_idx').where).toBeDefined();
    expect(columnNames(nodes, 'nodes_live_parent_updated_idx')).toEqual([
      'owner_id',
      'parent_id',
      'updated_at',
    ]);
    expect(indexOf(conversations, 'conversations_user_updated_idx').where).toBeDefined();
    expect(indexOf(conversations, 'conversations_user_trash_idx').where).toBeDefined();
    expect(indexOf(workspaceInvites, 'workspace_invites_pending_idx').where).toBeDefined();
  });

  test('nodes lower(name) expression index for case-insensitive lookup', () => {
    const idx = indexOf(nodes, 'nodes_live_parent_lower_name_idx');
    expect(idx.where).toBeDefined();
    expect(columnNames(nodes, 'nodes_live_parent_lower_name_idx')).toEqual([
      'owner_id',
      'parent_id',
      'expression',
    ]);
  });

  test('covering trailing id on prune scans', () => {
    expect(columnNames(browserHistory, 'browser_history_user_idx')).toEqual([
      'user_id',
      'last_visited_at',
      'id',
    ]);
    const prune = indexOf(clipboardItems, 'clipboard_items_unpinned_prune_idx');
    expect(prune.where).toBeDefined();
    expect(columnNames(clipboardItems, 'clipboard_items_unpinned_prune_idx')).toEqual([
      'user_id',
      'updated_at',
      'id',
    ]);
  });
});

describe('migration 0014 carries the change to existing data', () => {
  const sql = readFileSync(
    path.join(
      import.meta.dir,
      '..',
      '..',
      '..',
      'packages/server/src/db/migrations/0015_constraints_indexes.sql',
    ),
    'utf8',
  );

  test('normalizes legacy values and dedupes before constraints apply', () => {
    expect(sql).toContain(`UPDATE "conversations" SET "kind" = 'agent'`);
    expect(sql).toContain('ROW_NUMBER() OVER (PARTITION BY "user_id", "url"');
    expect(sql).toContain('ROW_NUMBER() OVER (PARTITION BY "user_id", "hash"');
    expect(sql).toContain('ROW_NUMBER() OVER (PARTITION BY "podcast_id", "guid"');
    expect(sql).toContain('ROW_NUMBER() OVER (PARTITION BY "user_id", "source", "external_id"');
    expect(sql.indexOf('DELETE FROM "browser_history"')).toBeLessThan(
      sql.indexOf('CREATE UNIQUE INDEX "browser_history_user_url_unique"'),
    );
  });

  test('creates the unique/partial indexes and CHECKs', () => {
    expect(sql).toContain('CREATE UNIQUE INDEX "clipboard_items_user_hash_unique"');
    expect(sql).toContain('CREATE INDEX "nodes_live_parent_lower_name_idx"');
    expect(sql).toContain('lower("name")');
    expect(sql).toContain('ADD CONSTRAINT "music_reports_has_target"');
    expect(sql).toContain('ADD COLUMN "kind" text DEFAULT \'shared\' NOT NULL');
    expect(sql).toContain('ADD COLUMN "client_id" text');
  });
});

describe('remaining status/kind CHECKs (§14, PLAN row 10)', () => {
  test('every closed-set column carries its CHECK in the schema', () => {
    expect(checkNames(musicTracks)).toContain('music_tracks_residency');
    expect(checkNames(musicAcquisitions)).toContain('music_acquisitions_kind');
    expect(checkNames(musicAcquisitions)).toContain('music_acquisitions_status');
    expect(checkNames(musicPlaylists)).toContain('music_playlists_kind');
    expect(checkNames(musicShares)).toContain('music_shares_kind');
    expect(checkNames(musicShares)).toContain('music_shares_visibility');
    expect(checkNames(keychainItems)).toContain('keychain_items_type');
    expect(checkNames(keychainShares)).toContain('keychain_shares_type');
    expect(checkNames(pdfAnnotations)).toContain('pdf_annotations_type');
    expect(checkNames(videoLibraryItems)).toContain('video_library_items_kind');
    expect(checkNames(dbConnections)).toContain('db_connections_engine');
    expect(checkNames(sshHosts)).toContain('ssh_hosts_source');
  });
});

describe('owner-first kind/status indexes (§6, PLAN row 12)', () => {
  test('composite indexes lead with user_id then the filter column', () => {
    expect(columnNames(musicTracks, 'music_tracks_user_residency_created_idx')).toEqual([
      'user_id',
      'residency',
      'created_at',
    ]);
    expect(columnNames(musicPlaylists, 'music_playlists_user_kind_updated_idx')).toEqual([
      'user_id',
      'kind',
      'updated_at',
    ]);
    expect(columnNames(keychainItems, 'keychain_items_user_type_idx')).toEqual([
      'user_id',
      'type',
    ]);
    expect(columnNames(videoLibraryItems, 'video_library_items_user_kind_updated_idx')).toEqual([
      'user_id',
      'kind',
      'updated_at',
    ]);
  });

  test('partial indexes cover only the hot subsets', () => {
    const active = indexOf(musicAcquisitions, 'music_acquisitions_active_idx');
    expect(active.where).toBeDefined();
    expect(columnNames(musicAcquisitions, 'music_acquisitions_active_idx')).toEqual([
      'user_id',
      'created_at',
    ]);
    const live = indexOf(musicShares, 'music_shares_live_idx');
    expect(live.where).toBeDefined();
    expect(columnNames(musicShares, 'music_shares_live_idx')).toEqual(['user_id', 'created_at']);
  });
});

describe('migration 0024 carries the change to existing data', () => {
  const sql = readFileSync(
    path.join(
      import.meta.dir,
      '..',
      '..',
      '..',
      'packages/server/src/db/migrations/0024_status_kind_checks_indexes.sql',
    ),
    'utf8',
  );

  test('normalizes legacy values before the CHECKs apply', () => {
    expect(sql).toContain(`UPDATE "music_tracks" SET "residency" = 'remote'`);
    expect(sql).toContain(`UPDATE "music_acquisitions" SET "status" = 'failed'`);
    expect(sql).toContain(`UPDATE "keychain_items" SET "type" = 'note'`);
    expect(sql.indexOf('UPDATE "ssh_hosts"')).toBeLessThan(
      sql.indexOf('ADD CONSTRAINT "ssh_hosts_source"'),
    );
  });

  test('creates the indexes and CHECKs', () => {
    expect(sql).toContain('CREATE INDEX "music_acquisitions_active_idx"');
    expect(sql).toContain('CREATE INDEX "music_shares_live_idx"');
    expect(sql).toContain('ADD CONSTRAINT "music_tracks_residency"');
    expect(sql).toContain('ADD CONSTRAINT "db_connections_engine"');
    expect(sql).toContain(`CHECK ("video_library_items"."kind" in ('movie', 'show', 'other'))`);
  });
});

describe('SQLSTATE mapping (§14)', () => {
  function pgError(code: string, constraint?: string): Error {
    return Object.assign(new Error('driver message that must not be parsed'), {
      code,
      constraint,
    });
  }

  test('integrity violations map by SQLSTATE + constraint name', () => {
    expect(mapDbError(pgError('23505', 'browser_history_user_url_unique'))).toEqual({
      code: 'CONFLICT',
      sqlstate: '23505',
      constraint: 'browser_history_user_url_unique',
      message: 'A row with the same unique key already exists',
    });
    expect(mapDbError(pgError('23503'))?.code).toBe('CONFLICT');
    expect(mapDbError(pgError('23514', 'conversations_kind'))?.code).toBe('BAD_REQUEST');
    expect(mapDbError(pgError('23P01'))?.code).toBe('CONFLICT');
    expect(mapDbError(pgError('40001'))?.message).toContain('retry');
  });

  test('walks the Drizzle cause chain', () => {
    const wrapped = new Error('Failed query', { cause: pgError('23505', 'x_unique') });
    expect(mapDbError(wrapped)?.constraint).toBe('x_unique');
  });

  test('unknown errors stay unmapped for rethrow', () => {
    expect(mapDbError(new Error('boom'))).toBeNull();
    expect(mapDbError(pgError('XX000'))).toBeNull();
    expect(mapDbError('23505')).toBeNull();
    expect(mapDbError(null)).toBeNull();
  });
});
