/**
 * Per-tenant uniques + composite tenant FK inventory (PLAN row 9,
 * database.md §2 boxes 2–3, issue #224). Measured against the Drizzle
 * schema (91 tables incl. Better Auth, 62 carrying `workspace_id`):
 * schema (91 tables incl. Better Auth, 62 carrying `workspace_id`):
 * every unique index/constraint, every owner/composite primary key and
 * every foreign key whose parent carries `workspace_id` is classified
 * exactly once here, gate-tested in
 * `.dev/tests/unit/db-tenant-uniques.test.ts` so a new unique or tenant
 * FK cannot land unclassified.
 *
 * Dispositions:
 * - `rekey-workspace`: owner-scoped unique on a tenant table; the flip
 *   re-keys it on `workspace_id` (prepared SQL in
 *   `tenant-uniques-sql.ts`, collision audit in
 *   `tenant-uniques-audit.ts`). Rides the `workspace_id` NOT NULL flip
 *   (row 21): a unique key containing a nullable `workspace_id` would
 *   treat null-workspace rows as distinct and silently stop enforcing.
 * - `promote-to-unique`: live sibling-name partial unique on `nodes`
 *   (owner-keyed since migration 0051, §1 sibling names); the flip
 *   re-keys it on `workspace_id` with NULLS NOT DISTINCT.
 * - `parent-scoped`: keyed by a parent row id; tenant safety comes
 *   from the composite FK on that parent column, no re-key needed.
 * - `global-identity`: token/hash/uuid identity, unique across tenants
 *   by design.
 * - `user-scoped`: table carries no `workspace_id`; the account is the
 *   tenant unit for that data (browser, clipboard, keychain, social).
 * - `tenant-defining`: `workspaces` itself; slug is unique per owner.
 * - `owner-pk` / `composite-pk`: primary keys that are owner-scoped or
 *   composite; account state or join rows. Named layouts (§1) carry a
 *   surrogate id plus the per-account name unique below.
 */

export type UniqueDisposition =
  | 'rekey-workspace'
  | 'promote-to-unique'
  | 'parent-scoped'
  | 'global-identity'
  | 'user-scoped'
  | 'tenant-defining'
  | 'owner-pk'
  | 'composite-pk';

export interface UniqueInventoryEntry {
  table: string;
  /** Index/constraint name, or `<table>:pk(<cols>)` for primary keys. */
  name: string;
  columns: string[];
  disposition: UniqueDisposition;
  reason: string;
  /** Flip target for `rekey-workspace` / `promote-to-unique`. */
  newName?: string;
  newColumns?: string[];
  /** Partial-index predicate carried across the re-key, SQL text. */
  partialWhere?: string;
  /** App call sites that must move with the flip (onConflict targets). */
  callSites?: string[];
}

const REKEY = 'owner-scoped unique on a tenant table; re-keys on workspace_id at the flip';
const PARENT = 'keyed by parent row id; composite FK on the parent column carries tenant safety';
const GLOBAL = 'global identity (token/hash/uuid); unique across tenants by design';
const USER = 'no workspace_id on this table; the account is the tenant unit';
const OWNER_PK = 'one row per account by design; workspace flip does not change cardinality';

export const UNIQUE_INVENTORY: UniqueInventoryEntry[] = [
  // --- rekey-workspace: the per-tenant uniques proper (5) ---
  {
    table: 'document_states',
    name: 'document_states_user_file_idx',
    columns: ['user_id', 'file_key'],
    disposition: 'rekey-workspace',
    reason: REKEY,
    newName: 'document_states_workspace_file_idx',
    newColumns: ['workspace_id', 'file_key'],
    callSites: ['packages/server/src/document/part-03.ts onConflict target [userId, fileKey]'],
  },
  {
    table: 'db_export_schedules',
    name: 'db_export_schedules_unique_idx',
    columns: ['user_id', 'schema_name', 'table_name', 'format', 'connection_id'],
    disposition: 'rekey-workspace',
    reason: REKEY,
    newName: 'db_export_schedules_workspace_unique_idx',
    newColumns: ['workspace_id', 'schema_name', 'table_name', 'format', 'connection_id'],
  },
  {
    table: 'music_stations',
    name: 'music_stations_user_source_external_unique',
    columns: ['user_id', 'source', 'external_id'],
    disposition: 'rekey-workspace',
    reason: REKEY,
    newName: 'music_stations_workspace_source_external_unique',
    newColumns: ['workspace_id', 'source', 'external_id'],
    partialWhere: "external_id <> ''",
  },
  {
    table: 'search_chunks',
    name: 'search_chunks_node_chunk_idx',
    columns: ['user_id', 'node_id', 'chunk_index'],
    disposition: 'rekey-workspace',
    reason: REKEY,
    newName: 'search_chunks_workspace_node_chunk_idx',
    newColumns: ['workspace_id', 'node_id', 'chunk_index'],
  },
  {
    table: 'git_repos',
    name: 'git_repos_owner_repo_idx',
    columns: ['owner_id', 'repo_id'],
    disposition: 'rekey-workspace',
    reason: REKEY,
    newName: 'git_repos_workspace_repo_idx',
    newColumns: ['workspace_id', 'repo_id'],
    callSites: ['packages/server/src/git-repo-mirror.ts onConflict target nodeId'],
  },
  // --- promote-to-unique: live sibling names (§1) ---
  {
    table: 'nodes',
    name: 'nodes_live_parent_lower_name_idx',
    columns: [
      'owner_id',
      "coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)",
      'lower(name)',
    ],
    disposition: 'promote-to-unique',
    reason: 'owner-keyed live sibling-name unique (0043) re-keys on workspace_id at the flip (§1)',
    newName: 'nodes_live_workspace_parent_lower_name_idx',
    newColumns: ['workspace_id', 'parent_id', 'lower(name)'],
    partialWhere: 'deleted_at is null',
  },
  // --- parent-scoped ---
  {
    table: 'chat_messages',
    name: 'chat_messages_conversation_seq_idx',
    columns: ['conversation_id', 'seq'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'chat_messages',
    name: 'chat_messages_sender_client_idx',
    columns: ['sender_id', 'client_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
    partialWhere: 'client_id is not null',
  },
  {
    table: 'doc_updates',
    name: 'doc_updates_node_seq_idx',
    columns: ['node_id', 'seq'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'doc_snapshots',
    name: 'doc_snapshots_node_upto_idx',
    columns: ['node_id', 'upto_seq'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'doc_versions',
    name: 'doc_versions_node_version_idx',
    columns: ['node_id', 'version_no'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'file_versions',
    name: 'file_versions_node_version_unique',
    columns: ['node_id', 'version_no'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'media_derivatives',
    name: 'media_derivatives_node_kind_recipe_unique',
    columns: ['node_id', 'kind', 'recipe_version'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'music_podcast_episodes',
    name: 'music_podcast_episodes_podcast_guid_unique',
    columns: ['podcast_id', 'guid'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'music_playlist_items',
    name: 'music_playlist_items_playlist_track_idx',
    columns: ['playlist_id', 'track_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'music_playlist_items',
    name: 'music_playlist_items_playlist_order_key_idx',
    columns: ['playlist_id', 'order_key'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'video_playlist_items',
    name: 'video_playlist_items_playlist_order_key_idx',
    columns: ['playlist_id', 'order_key'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'music_tracks',
    name: 'music_tracks_media_asset_idx',
    columns: ['media_asset_node_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'video_library_items',
    name: 'video_library_items_media_asset_idx',
    columns: ['media_asset_node_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'video_playlist_items',
    name: 'video_playlist_items_playlist_item_idx',
    columns: ['playlist_id', 'item_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'node_shares',
    name: 'node_shares_live_user_idx',
    columns: ['node_id', 'subject_user_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
    partialWhere: 'revoked_at is null and subject_user_id is not null',
  },
  {
    table: 'node_shares',
    name: 'node_shares_live_workspace_idx',
    columns: ['node_id', 'subject_workspace_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
    partialWhere: 'revoked_at is null and subject_workspace_id is not null',
  },
  {
    table: 'cad_projects',
    name: 'cad_projects_cad_design_idx',
    columns: ['cad_design_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'nodes',
    name: 'nodes_workspace_id_id_idx',
    columns: ['workspace_id', 'id'],
    disposition: 'parent-scoped',
    reason: 'composite parent key for child composite FKs (§19, migration 0070 concurrent)',
  },
  {
    table: 'oauth_grants',
    name: 'oauth_grants_workspace_id_idx',
    columns: ['workspace_id', 'id'],
    disposition: 'parent-scoped',
    reason: 'composite parent key for refresh-token composite FK (§19, migration 0069)',
  },
  {
    table: 'node_comments',
    name: 'node_comments_node_id_id_idx',
    columns: ['node_id', 'id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'tags',
    name: 'tags_live_workspace_name_idx',
    columns: ['workspace_id', 'name'],
    disposition: 'parent-scoped',
    reason: 'already tenant-leading: one live canonical tag name per workspace',
    partialWhere: 'deleted_at is null',
  },
  // --- global-identity ---
  {
    table: 'oauth_authorization_codes',
    name: 'oauth_codes_hash_idx',
    columns: ['code_hash'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'oauth_refresh_tokens',
    name: 'oauth_refresh_hash_idx',
    columns: ['token_hash'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'user',
    name: 'user_email_unique',
    columns: ['email'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'user',
    name: 'user_email_lower_idx',
    columns: ['lower(email)'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'session',
    name: 'session_token_unique',
    columns: ['token'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'blobs',
    name: 'blobs_storage_key_unique',
    columns: ['storage_key'],
    disposition: 'global-identity',
    reason: 'content-addressed catalogue; ownership lives on referencing rows',
  },
  {
    table: 'diagrams',
    name: 'diagrams_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'video_bookmarks',
    name: 'video_bookmarks_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'blender_scenes',
    name: 'blender_scenes_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'browser_bookmarks',
    name: 'browser_bookmarks_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'browser_downloads',
    name: 'browser_downloads_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'browser_history',
    name: 'browser_history_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'cad_designs',
    name: 'cad_designs_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'clipboard_items',
    name: 'clipboard_items_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'conversations',
    name: 'conversations_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'db_connections',
    name: 'db_connections_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'document_states',
    name: 'document_states_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'illustrator_documents',
    name: 'illustrator_documents_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_acquisitions',
    name: 'music_acquisitions_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_blocks',
    name: 'music_blocks_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_follows',
    name: 'music_follows_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_history',
    name: 'music_history_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_playlists',
    name: 'music_playlists_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_podcast_bookmarks',
    name: 'music_podcast_bookmarks_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_podcast_episodes',
    name: 'music_podcast_episodes_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_podcasts',
    name: 'music_podcasts_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_reports',
    name: 'music_reports_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_share_comments',
    name: 'music_share_comments_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_share_likes',
    name: 'music_share_likes_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_shares',
    name: 'music_shares_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_stations',
    name: 'music_stations_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_tracks',
    name: 'music_tracks_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'pdf_annotations',
    name: 'pdf_annotations_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'presentations',
    name: 'presentations_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'sheet_workbooks',
    name: 'sheet_workbooks_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'ssh_hosts',
    name: 'ssh_hosts_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'video_library_items',
    name: 'video_library_items_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'video_playlists',
    name: 'video_playlists_uuid_id_idx',
    columns: ['uuid_id'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'mcp_tokens',
    name: 'mcp_tokens_hash_idx',
    columns: ['token_hash'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'keychain_shares',
    name: 'keychain_shares_token_hash_unique',
    columns: ['token_hash'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'music_shares',
    name: 'music_shares_token_unique',
    columns: ['token'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'workspace_invites',
    name: 'workspace_invites_token_hash_idx',
    columns: ['token_hash'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'share_links',
    name: 'share_links_token_hash_idx',
    columns: ['token_hash'],
    disposition: 'global-identity',
    reason: GLOBAL,
  },
  {
    table: 'jobs',
    name: 'jobs_dedupe_active_idx',
    columns: ['dedupe_key'],
    disposition: 'global-identity',
    reason:
      'active-job dedupe coalesces enqueue globally by design; workspace_id is nullable for system jobs',
    partialWhere: "dedupe_key is not null and status in ('pending', 'running')",
  },
  {
    table: 'plugin_scope_state',
    name: 'plugin_scope_state_install_idx',
    columns: ['scope'],
    disposition: 'global-identity',
    reason: 'one install-scope row',
    partialWhere: "scope = 'install'",
  },
  {
    table: 'plugin_scope_state',
    name: 'plugin_scope_state_account_idx',
    columns: ['account_id'],
    disposition: 'global-identity',
    reason: 'one account-scope row per account',
    partialWhere: "scope = 'account'",
  },
  // --- user-scoped (no workspace_id) ---
  {
    table: 'browser_history',
    name: 'browser_history_user_url_unique',
    columns: ['user_id', 'url'],
    disposition: 'user-scoped',
    reason: USER,
  },
  {
    table: 'clipboard_items',
    name: 'clipboard_items_user_hash_unique',
    columns: ['user_id', 'hash'],
    disposition: 'user-scoped',
    reason: USER,
  },
  {
    table: 'host_capability_grants',
    name: 'host_capability_grants_unique_idx',
    columns: ['user_id', 'host', 'path_prefix'],
    disposition: 'user-scoped',
    reason: USER,
  },
  {
    table: 'keychain_vaults',
    name: 'keychain_vaults_user_id_unique',
    columns: ['user_id'],
    disposition: 'user-scoped',
    reason: USER,
  },
  {
    table: 'music_blocks',
    name: 'music_blocks_pair_idx',
    columns: ['user_id', 'blocked_user_id'],
    disposition: 'user-scoped',
    reason: USER,
  },
  {
    table: 'music_follows',
    name: 'music_follows_pair_idx',
    columns: ['follower_id', 'followee_id'],
    disposition: 'user-scoped',
    reason: USER,
  },
  {
    table: 'music_share_likes',
    name: 'music_share_likes_pair_idx',
    columns: ['share_id', 'user_id'],
    disposition: 'user-scoped',
    reason: USER,
  },
  {
    table: 'service_keys',
    name: 'service_keys_user_service_unique',
    columns: ['user_id', 'service'],
    disposition: 'user-scoped',
    reason: USER,
  },
  // --- tenant-defining ---
  {
    table: 'workspaces',
    name: 'workspaces_owner_slug_idx',
    columns: ['owner_id', 'slug'],
    disposition: 'tenant-defining',
    reason: 'the tenant unit itself; slug unique per owner among live rows (§11)',
    partialWhere: 'deleted_at is null',
  },
  {
    table: 'workspaces',
    name: 'workspaces_personal_owner_idx',
    columns: ['owner_id'],
    disposition: 'tenant-defining',
    reason: 'one live personal workspace per owner',
    partialWhere: "kind = 'personal' and deleted_at is null",
  },
  // --- owner-pk ---
  {
    table: 'browser_sessions',
    name: 'browser_sessions:pk(user_id)',
    columns: ['user_id'],
    disposition: 'owner-pk',
    reason: OWNER_PK,
  },
  {
    table: 'github_connections',
    name: 'github_connections:pk(user_id)',
    columns: ['user_id'],
    disposition: 'owner-pk',
    reason: OWNER_PK,
  },
  {
    table: 'layouts',
    name: 'layouts_user_name_lower_idx',
    columns: ['user_id', 'lower(name)'],
    disposition: 'rekey-workspace',
    reason:
      'named layout unique per account (§1); flip leads with workspace_id, keeping per-account names inside the workspace',
    newName: 'layouts_workspace_user_name_lower_idx',
    newColumns: ['workspace_id', 'user_id', 'lower(name)'],
  },
  {
    table: 'music_queue',
    name: 'music_queue:pk(user_id)',
    columns: ['user_id'],
    disposition: 'owner-pk',
    reason: OWNER_PK,
  },
  {
    table: 'music_social_profiles',
    name: 'music_social_profiles:pk(user_id)',
    columns: ['user_id'],
    disposition: 'owner-pk',
    reason: OWNER_PK,
  },
  {
    table: 'user_active_host',
    name: 'user_active_host:pk(user_id)',
    columns: ['user_id'],
    disposition: 'owner-pk',
    reason: OWNER_PK,
  },
  // --- composite-pk ---
  {
    table: 'idempotency_keys',
    name: 'idempotency_keys:pk(workspace_id,actor_id,key)',
    columns: ['workspace_id', 'actor_id', 'key'],
    disposition: 'composite-pk',
    reason: 'already tenant-leading: workspace + actor scoped idempotency key',
  },
  {
    table: 'music_playlist_items',
    name: 'music_playlist_items:pk(playlist_id,track_id)',
    columns: ['playlist_id', 'track_id'],
    disposition: 'composite-pk',
    reason: PARENT,
  },
  {
    table: 'video_playlist_items',
    name: 'video_playlist_items:pk(playlist_id,item_id)',
    columns: ['playlist_id', 'item_id'],
    disposition: 'composite-pk',
    reason: PARENT,
  },
  {
    table: 'outbox_deliveries',
    name: 'outbox_deliveries:pk(event_id,consumer)',
    columns: ['event_id', 'consumer'],
    disposition: 'composite-pk',
    reason: PARENT,
  },
  {
    table: 'workspace_members',
    name: 'workspace_members:pk(workspace_id,user_id)',
    columns: ['workspace_id', 'user_id'],
    disposition: 'composite-pk',
    reason: 'already tenant-leading',
  },
  {
    table: 'conversation_participants',
    name: 'conversation_participants:pk(conversation_id,user_id)',
    columns: ['conversation_id', 'user_id'],
    disposition: 'composite-pk',
    reason: PARENT,
  },
  // --- node subtypes/satellites, rows 12-13 (migration 0071) ---
  {
    table: 'documents',
    name: 'documents_document_state_idx',
    columns: ['document_state_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'sheets',
    name: 'sheets_sheet_workbook_idx',
    columns: ['sheet_workbook_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'sheet_tabs',
    name: 'sheet_tabs_sheet_tab_key_idx',
    columns: ['sheet_node_id', 'tab_key'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'sheet_tabs',
    name: 'sheet_tabs_sheet_position_idx',
    columns: ['sheet_node_id', 'position'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'node_comments',
    name: 'node_comments_source_key_idx',
    columns: ['node_id', 'source', 'source_key'],
    disposition: 'parent-scoped',
    reason: PARENT,
    partialWhere: 'source_key is not null and deleted_at is null',
  },
  {
    table: 'document_states',
    name: 'document_states_node_idx',
    columns: ['node_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'sheet_workbooks',
    name: 'sheet_workbooks_node_idx',
    columns: ['node_id'],
    disposition: 'parent-scoped',
    reason: PARENT,
  },
  {
    table: 'sheet_cells',
    name: 'sheet_cells:pk(tab_id,row_key,col_key)',
    columns: ['tab_id', 'row_key', 'col_key'],
    disposition: 'composite-pk',
    reason: PARENT,
  },
  {
    table: 'git_refs',
    name: 'git_refs:pk(repo_node_id,name)',
    columns: ['repo_node_id', 'name'],
    disposition: 'composite-pk',
    reason: PARENT,
  },
  {
    table: 'user_settings',
    name: 'user_settings:pk(user_id,key)',
    columns: ['user_id', 'key'],
    disposition: 'composite-pk',
    reason: 'per-key settings rows (§1); the account is the tenant unit for own settings',
  },
  {
    table: 'workspace_settings',
    name: 'workspace_settings:pk(workspace_id,key)',
    columns: ['workspace_id', 'key'],
    disposition: 'composite-pk',
    reason: 'already tenant-leading: per-key workspace defaults (§1)',
  },
  {
    table: 'node_tags',
    name: 'node_tags:pk(node_id,tag_id)',
    columns: ['node_id', 'tag_id'],
    disposition: 'composite-pk',
    reason: PARENT,
  },
];

/**
 * Composite tenant FK candidates: every FK whose parent carries
 * `workspace_id`, plus plain reference columns on tenant tables that
 * have no FK yet (`missing-fk`). The formerly blocked children
 * (`chat_messages`, both playlist-item joins,
 * `music_podcast_bookmarks`, `user_active_host`) gained a
 * parent-derived `workspace_id` in the row 9 expand phase
 * (backfilled + trigger-stamped from the defining parent,
 * `workspace-backfill-sql.ts` / `workspace-stamp-sql.ts`), so their
 * FKs are `composite-ready` like the rest. `outbox_deliveries`
 * parents on `outbox_events`, whose `workspace_id` stays nullable
 * for system rows by design; ADR-0039 settles its semantics as
 * `composite-ready-system-nullable`: parent-derived workspace
 * (null exactly for system events), MATCH SIMPLE composite FK plus
 * the retained single-column event FK at the flip. No candidate is
 * blocked.
 */
export type TenantFkDisposition =
  'composite-ready' | 'missing-fk' | 'composite-ready-system-nullable';

export interface TenantFkInventoryEntry {
  child: string;
  column: string;
  parent: string;
  /** Parent key column; `id` unless the parent is a node subtype. */
  /** Parent key column; subtype parents key by node_id, not id. */
  parentColumn?: string;
  disposition: TenantFkDisposition;
  /** Existing single-column FK name; null when no FK exists yet. */
  currentFkName: string | null;
  onDelete: 'cascade' | 'set null';
  reason: string;
}

const READY = 'child and parent both carry workspace_id; swap to composite FK at the flip';

export const TENANT_FK_INVENTORY: TenantFkInventoryEntry[] = [
  // --- composite-ready (7) ---
  {
    child: 'nodes',
    column: 'parent_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'nodes_parent_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'doc_updates',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'doc_updates_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'doc_versions',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'doc_versions_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'music_podcast_episodes',
    column: 'podcast_id',
    parent: 'music_podcasts',
    disposition: 'composite-ready',
    currentFkName: 'music_podcast_episodes_podcast_id_music_podcasts_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'search_chunks',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'search_chunks_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'doc_snapshots',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'doc_snapshots_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'db_export_schedules',
    column: 'connection_id',
    parent: 'db_connections',
    disposition: 'composite-ready',
    currentFkName: 'db_export_schedules_connection_id_db_connections_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  // --- composite-ready: file versions node FK, migration 0072 (1) ---
  // --- missing-fk: plain reference columns on tenant tables (2) ---
  {
    child: 'file_versions',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'file_versions_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  // --- missing-fk: plain reference columns on tenant tables (2) ---
  {
    child: 'music_history',
    column: 'track_id',
    parent: 'music_tracks',
    disposition: 'missing-fk',
    currentFkName: null,
    onDelete: 'set null',
    reason:
      'plain integer, no FK yet; composite FK with SET NULL (track_id) so history survives track deletion (PG15+ column-list form)',
  },
  {
    child: 'music_acquisitions',
    column: 'track_id',
    parent: 'music_tracks',
    disposition: 'missing-fk',
    currentFkName: null,
    onDelete: 'set null',
    reason:
      'plain integer, no FK yet; composite FK with SET NULL (track_id) so the acquisition log survives track deletion (PG15+ column-list form)',
  },
  // --- composite-ready: parent-derived children, row 9 expand (7) ---
  {
    child: 'chat_messages',
    column: 'conversation_id',
    parent: 'conversations',
    disposition: 'composite-ready',
    currentFkName: 'chat_messages_conversation_id_conversations_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'music_playlist_items',
    column: 'playlist_id',
    parent: 'music_playlists',
    disposition: 'composite-ready',
    currentFkName: 'music_playlist_items_playlist_id_music_playlists_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'music_playlist_items',
    column: 'track_id',
    parent: 'music_tracks',
    disposition: 'composite-ready',
    currentFkName: 'music_playlist_items_track_id_music_tracks_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'video_playlist_items',
    column: 'playlist_id',
    parent: 'video_playlists',
    disposition: 'composite-ready',
    currentFkName: 'video_playlist_items_playlist_id_video_playlists_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'video_playlist_items',
    column: 'item_id',
    parent: 'video_library_items',
    disposition: 'composite-ready',
    currentFkName: 'video_playlist_items_item_id_video_library_items_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'music_podcast_bookmarks',
    column: 'episode_id',
    parent: 'music_podcast_episodes',
    disposition: 'composite-ready',
    currentFkName: 'music_podcast_bookmarks_episode_id_music_podcast_episodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'user_active_host',
    column: 'host_id',
    parent: 'ssh_hosts',
    disposition: 'composite-ready',
    currentFkName: 'user_active_host_host_id_ssh_hosts_id_fk',
    onDelete: 'set null',
    reason: READY,
  },
  // --- composite-ready: participants/sharing, migration 0052 (3) ---
  {
    child: 'conversation_participants',
    column: 'conversation_id',
    parent: 'conversations',
    disposition: 'composite-ready',
    currentFkName: 'conversation_participants_conversation_id_conversations_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'node_shares',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'node_shares_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'share_links',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'share_links_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  // --- composite-ready: OAuth grants, migrations 0053+0054 (2) ---
  {
    child: 'oauth_refresh_tokens',
    column: 'grant_id',
    parent: 'oauth_grants',
    disposition: 'composite-ready',
    currentFkName: 'oauth_refresh_tokens_grant_id_oauth_grants_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  // --- composite-ready: media assets, migration 0066 (4) ---
  {
    child: 'media_assets',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'media_assets_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'media_derivatives',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'media_derivatives_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'music_tracks',
    column: 'media_asset_node_id',
    parent: 'media_assets',
    disposition: 'composite-ready',
    currentFkName: 'music_tracks_media_asset_node_id_media_assets_node_id_fk',
    onDelete: 'set null',
    reason: READY,
  },
  {
    child: 'video_library_items',
    column: 'media_asset_node_id',
    parent: 'media_assets',
    disposition: 'composite-ready',
    currentFkName: 'video_library_items_media_asset_node_id_media_assets_node_id_fk',
    onDelete: 'set null',
    reason: READY,
  },
  // --- composite-ready: node comments/tags, migration 0067 (4) ---
  {
    child: 'node_comments',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'node_comments_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'node_comments',
    column: 'parent_comment_id',
    parent: 'node_comments',
    disposition: 'composite-ready',
    currentFkName: 'node_comments_parent_comment_id_node_comments_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'node_tags',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'node_tags_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'node_tags',
    column: 'tag_id',
    parent: 'tags',
    disposition: 'composite-ready',
    currentFkName: 'node_tags_tag_id_tags_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  // --- composite-ready: node subtypes, rows 12-13 (10) ---
  {
    child: 'documents',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'documents_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'mcp_tokens',
    column: 'oauth_grant_id',
    parent: 'oauth_grants',
    disposition: 'composite-ready-system-nullable',
    currentFkName: 'mcp_tokens_oauth_grant_id_oauth_grants_id_fk',
    onDelete: 'cascade',
    reason:
      'workspace binding is optional on mcp_tokens (null = account-wide token, oauth_grant_id null with it); MATCH SIMPLE composite FK plus retained single-column grant FK, OAuth-minted tokens always carry the grant workspace',
  },
  {
    child: 'documents',
    column: 'document_state_id',
    parent: 'document_states',
    disposition: 'composite-ready',
    currentFkName: 'documents_document_state_id_document_states_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'sheets',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'sheets_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'sheets',
    column: 'sheet_workbook_id',
    parent: 'sheet_workbooks',
    disposition: 'composite-ready',
    currentFkName: 'sheets_sheet_workbook_id_sheet_workbooks_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'sheet_tabs',
    column: 'sheet_node_id',
    parent: 'sheets',
    parentColumn: 'node_id',
    disposition: 'composite-ready',
    currentFkName: 'sheet_tabs_sheet_node_id_sheets_node_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'sheet_cells',
    column: 'tab_id',
    parent: 'sheet_tabs',
    disposition: 'composite-ready',
    currentFkName: 'sheet_cells_tab_id_sheet_tabs_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'sheet_cells',
    column: 'sheet_node_id',
    parent: 'sheets',
    parentColumn: 'node_id',
    disposition: 'composite-ready',
    currentFkName: 'sheet_cells_sheet_node_id_sheets_node_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'document_states',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'document_states_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'sheet_workbooks',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'sheet_workbooks_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'pdf_annotations',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'pdf_annotations_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  // --- composite-ready: CAD/git metadata, migration 0072 (4) ---
  {
    child: 'cad_projects',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'cad_projects_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'cad_projects',
    column: 'cad_design_id',
    parent: 'cad_designs',
    disposition: 'composite-ready',
    currentFkName: 'cad_projects_cad_design_id_cad_designs_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'git_repos',
    column: 'node_id',
    parent: 'nodes',
    disposition: 'composite-ready',
    currentFkName: 'git_repos_node_id_nodes_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  {
    child: 'git_refs',
    column: 'repo_node_id',
    parent: 'git_repos',
    parentColumn: 'node_id',
    disposition: 'composite-ready',
    currentFkName: 'git_refs_repo_node_id_git_repos_node_id_fk',
    onDelete: 'cascade',
    reason: READY,
  },
  // --- blocked-child-no-workspace: outbox MATCH undecided (1) ---
  // --- composite-ready-system-nullable: ADR-0039 (1) ---
  {
    child: 'outbox_deliveries',
    column: 'event_id',
    parent: 'outbox_events',
    disposition: 'composite-ready-system-nullable',
    currentFkName: 'outbox_deliveries_event_id_outbox_events_id_fk',
    onDelete: 'cascade',
    reason:
      'parent workspace_id is nullable for system rows; MATCH SIMPLE composite FK plus retained single-column event FK, workspace parent-derived and null exactly for system events (ADR-0039)',
  },
];

/** Parent tables needing `UNIQUE(workspace_id, id)` for composite FKs. */
export const TENANT_FK_PARENTS: string[] = [
  ...new Set(TENANT_FK_INVENTORY.map((entry) => entry.parent)),
].sort();

/** Tables whose workspace_id must be null-free before the flip SQL runs. */
export const TENANT_FLIP_TABLES: string[] = [
  ...new Set([
    ...UNIQUE_INVENTORY.filter(
      (entry) =>
        entry.disposition === 'rekey-workspace' || entry.disposition === 'promote-to-unique',
    ).map((entry) => entry.table),
    // System-nullable child/parent stay out: their null workspaces
    // are legitimate system rows, never null-free (ADR-0039). The
    // parent unique still lands via the flip SQL parent set.
    ...TENANT_FK_INVENTORY.filter(
      (entry) => entry.disposition !== 'composite-ready-system-nullable',
    ).flatMap((entry) => [entry.child, entry.parent]),
  ]),
].sort();
