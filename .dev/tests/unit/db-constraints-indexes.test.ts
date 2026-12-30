import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { browserDownloads, browserHistory } from '../../../packages/client/src/db/browser-schema';
import { clipboardItems } from '../../../packages/client/src/db/clipboard-schema';
import { keychainItems, keychainShares } from '../../../packages/client/src/db/keychain-schema';
import { nodes } from '../../../packages/client/src/db/nodes-schema';
import { pdfAnnotations } from '../../../packages/client/src/db/pdf-schema';
import { agentMessages } from '../../../packages/client/src/db/tables/agent-messages';
import { conversations } from '../../../packages/client/src/db/tables/conversations';
import { dbConnections } from '../../../packages/client/src/db/tables/db-connections';
import { musicAcquisitions } from '../../../packages/client/src/db/tables/music-acquisitions';
import { musicPlaylists } from '../../../packages/client/src/db/tables/music-playlists';
import { musicPodcastEpisodes } from '../../../packages/client/src/db/tables/music-podcast-episodes';
import { musicReports } from '../../../packages/client/src/db/tables/music-reports';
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

/**
 * Parsed migration shape (PLAN 34): each statement reduced to its
 * kind, target and predicate, in file order. Exact-list assertions
 * below prove normalization/dedupe runs before the constraints that
 * need it, without pinning SQL spelling or whitespace.
 */
function migrationShape(sql: string): string[] {
  return sql
    .split('--> statement-breakpoint')
    .map((chunk) =>
      chunk
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/;$/, ''),
    )
    .filter(Boolean)
    .map((statement) => {
      const bare = statement.replaceAll('"', '');
      let match = bare.match(/^UPDATE (\w+) SET (\w+) = (.+?) WHERE/);
      if (match) return `update ${match[1]}.${match[2]} = ${match[3]}`;
      match = bare.match(/UPDATE (\w+) \w+ SET (\w+) = (\S+) FROM/);
      if (match) return `update ${match[1]}.${match[2]} = ${match[3]}`;
      match = bare.match(
        /^DELETE FROM (\w+).*ROW_NUMBER\(\) OVER \(PARTITION BY (.+?) ORDER BY ([^)]+)\)/,
      );
      if (match) {
        return `dedupe ${match[1]}(${match[2]?.replaceAll(' ', '')}) keep ${match[3]}`;
      }
      match = bare.match(/^DELETE FROM (\w+) WHERE (.+)$/);
      if (match) return `delete ${match[1]} where ${match[2]}`;
      match = bare.match(/^DROP INDEX (\w+)$/);
      if (match) return `drop-index ${match[1]}`;
      match = bare.match(/^ALTER TABLE (\w+) ADD COLUMN (\w+) (.+)$/);
      if (match) return `add-column ${match[1]}.${match[2]} ${match[3]}`;
      match = bare.match(
        /^CREATE (UNIQUE )?INDEX (\w+) ON (\w+) USING btree \((.+)\)(?: WHERE (.+))?$/,
      );
      if (match) {
        const kind = match[1] ? 'create-unique-index' : 'create-index';
        const cols = match[4]?.replaceAll(' ', '');
        return `${kind} ${match[2]} on ${match[3]}(${cols})${match[5] ? ` where ${match[5]}` : ''}`;
      }
      match = bare.match(/^ALTER TABLE (\w+) ADD CONSTRAINT (\w+) CHECK \((.+)\)$/);
      if (match) return `add-constraint ${match[1]}.${match[2]} check ${match[3]}`;
      return `unparsed: ${bare}`;
    });
}

function readMigration(name: string): string[] {
  return migrationShape(
    readFileSync(
      path.join(import.meta.dir, '..', '..', '..', `packages/server/src/db/migrations/${name}.sql`),
      'utf8',
    ),
  );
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

  test('nodes live sibling names are a partial unique index (§1, 0039)', () => {
    const idx = indexOf(nodes, 'nodes_live_parent_lower_name_idx');
    expect(idx.unique).toBe(true);
    expect(idx.where).toBeDefined();
    // owner + coalesce(parent_id, nil-uuid) + lower(name): root
    // siblings (null parent) collide instead of reading distinct.
    expect(columnNames(nodes, 'nodes_live_parent_lower_name_idx')).toEqual([
      'owner_id',
      'expression',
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

describe('migration 0015 carries the change to existing data', () => {
  test('exact statement sequence', () => {
    expect(readMigration('0015_constraints_indexes')).toEqual([
      "update conversations.kind = 'agent'",
      "update browser_downloads.status = 'failed'",
      'update browser_downloads.completed_at = created_at',
      'update browser_history.visit_count = 1',
      "update clipboard_items.kind = 'text'",
      "update music_stations.source = 'custom'",
      'update music_stations.bitrate = 0',
      'update music_stations.play_count = 0',
      'update music_podcast_episodes.duration_sec = NULL',
      'update music_podcast_episodes.position_sec = 0',
      'update music_podcast_episodes.episode_no = NULL',
      'update music_podcast_episodes.season_no = NULL',
      'delete music_reports where share_id IS NULL AND comment_id IS NULL',
      'update browser_history.visit_count = ranked.total',
      'dedupe browser_history(user_id,url) keep last_visited_at DESC, id DESC',
      'dedupe clipboard_items(user_id,hash) keep pinned DESC, updated_at DESC, id DESC',
      'dedupe music_podcast_episodes(podcast_id,guid) keep position_sec DESC, id ASC',
      'dedupe music_stations(user_id,source,external_id) keep id ASC',
      'drop-index browser_history_user_url_idx',
      'drop-index clipboard_items_user_hash_idx',
      'drop-index music_podcast_episodes_podcast_idx',
      'drop-index browser_history_user_idx',
      'drop-index conversations_user_updated_idx',
      'add-column chat_messages.client_id text',
      "add-column workspaces.kind text DEFAULT 'shared' NOT NULL",
      'add-column workspaces.storage_bytes bigint DEFAULT 0 NOT NULL',
      'create-unique-index browser_history_user_url_unique on browser_history(user_id,url)',
      'create-unique-index clipboard_items_user_hash_unique on clipboard_items(user_id,hash)',
      'create-index clipboard_items_unpinned_prune_idx on clipboard_items(user_id,updated_at,id) where clipboard_items.pinned = false',
      'create-index nodes_live_parent_updated_idx on nodes(owner_id,parent_id,updated_at) where nodes.deleted_at is null',
      'create-index nodes_live_parent_lower_name_idx on nodes(owner_id,parent_id,lower(name)) where nodes.deleted_at is null',
      'create-unique-index chat_messages_conversation_client_idx on chat_messages(conversation_id,client_id) where chat_messages.client_id is not null',
      'create-index conversations_user_trash_idx on conversations(user_id,deleted_at,id) where conversations.deleted_at is not null',
      'create-unique-index music_podcast_episodes_podcast_guid_unique on music_podcast_episodes(podcast_id,guid)',
      "create-unique-index music_stations_user_source_external_unique on music_stations(user_id,source,external_id) where music_stations.external_id <> ''",
      'create-index workspace_invites_pending_idx on workspace_invites(workspace_id,expires_at) where workspace_invites.accepted_at is null and workspace_invites.revoked_at is null',
      'create-index browser_history_user_idx on browser_history(user_id,last_visited_at,id)',
      'create-index conversations_user_updated_idx on conversations(user_id,updated_at,id) where conversations.deleted_at is null',
      "add-constraint browser_downloads.browser_downloads_status check browser_downloads.status in ('downloading', 'complete', 'failed')",
      'add-constraint browser_downloads.browser_downloads_completed_after_created check browser_downloads.completed_at is null or browser_downloads.completed_at >= browser_downloads.created_at',
      'add-constraint browser_history.browser_history_visit_count_positive check browser_history.visit_count >= 1',
      "add-constraint clipboard_items.clipboard_items_kind check clipboard_items.kind in ('text', 'html', 'image', 'files')",
      "add-constraint conversations.conversations_kind check conversations.kind in ('agent', 'acp', 'assistant', 'chat', 'percy')",
      'add-constraint music_podcast_episodes.music_podcast_episodes_ranges check (music_podcast_episodes.duration_sec is null or music_podcast_episodes.duration_sec >= 0) and music_podcast_episodes.position_sec >= 0 and (music_podcast_episodes.episode_no is null or music_podcast_episodes.episode_no >= 0) and (music_podcast_episodes.season_no is null or music_podcast_episodes.season_no >= 0)',
      'add-constraint music_reports.music_reports_has_target check num_nonnulls(music_reports.share_id, music_reports.comment_id) >= 1',
      "add-constraint music_stations.music_stations_source check music_stations.source in ('custom', 'radio-browser')",
      'add-constraint music_stations.music_stations_ranges check music_stations.bitrate >= 0 and music_stations.play_count >= 0',
      "add-constraint workspaces.workspaces_kind check workspaces.kind in ('personal', 'shared')",
      'add-constraint workspaces.workspaces_storage_bytes_nonnegative check workspaces.storage_bytes >= 0',
    ]);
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
    expect(columnNames(keychainItems, 'keychain_items_user_type_idx')).toEqual(['user_id', 'type']);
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
  test('exact statement sequence', () => {
    expect(readMigration('0024_status_kind_checks_indexes')).toEqual([
      "update music_tracks.residency = 'remote'",
      "update music_acquisitions.kind = 'http'",
      "update music_acquisitions.status = 'failed'",
      "update music_playlists.kind = 'manual'",
      "update music_shares.kind = 'track'",
      "update music_shares.visibility = 'link'",
      "update keychain_items.type = 'note'",
      "update keychain_shares.type = 'login'",
      "update pdf_annotations.type = 'note'",
      "update video_library_items.kind = 'other'",
      "update db_connections.engine = 'postgres'",
      "update ssh_hosts.source = 'manual'",
      'create-index keychain_items_user_type_idx on keychain_items(user_id,type)',
      "create-index music_acquisitions_active_idx on music_acquisitions(user_id,created_at)WHEREmusic_acquisitions.statusin('queued','downloading')",
      'create-index music_playlists_user_kind_updated_idx on music_playlists(user_id,kind,updated_at)',
      'create-index music_shares_live_idx on music_shares(user_id,created_at) where music_shares.revoked = false',
      'create-index music_tracks_user_residency_created_idx on music_tracks(user_id,residency,created_at)',
      'create-index video_library_items_user_kind_updated_idx on video_library_items(user_id,kind,updated_at)',
      "add-constraint keychain_items.keychain_items_type check keychain_items.type in ('login', 'passkey', 'otp', 'card', 'identity', 'note', 'key')",
      "add-constraint keychain_shares.keychain_shares_type check keychain_shares.type in ('login', 'passkey', 'otp', 'card', 'identity', 'note', 'key')",
      "add-constraint pdf_annotations.pdf_annotations_type check pdf_annotations.type in ('highlight', 'note')",
      "add-constraint db_connections.db_connections_engine check db_connections.engine in ('postgres', 'mysql', 'sqlite')",
      "add-constraint music_acquisitions.music_acquisitions_kind check music_acquisitions.kind in ('magnet', 'youtube', 'http')",
      "add-constraint music_acquisitions.music_acquisitions_status check music_acquisitions.status in ('queued', 'downloading', 'done', 'failed')",
      "add-constraint music_playlists.music_playlists_kind check music_playlists.kind in ('manual', 'smart')",
      "add-constraint music_shares.music_shares_kind check music_shares.kind in ('track', 'album', 'playlist')",
      "add-constraint music_shares.music_shares_visibility check music_shares.visibility in ('link', 'public')",
      "add-constraint music_tracks.music_tracks_residency check music_tracks.residency in ('client', 'server', 'remote')",
      "add-constraint ssh_hosts.ssh_hosts_source check ssh_hosts.source in ('manual', 'ssh-config')",
      "add-constraint video_library_items.video_library_items_kind check video_library_items.kind in ('movie', 'show', 'other')",
    ]);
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
