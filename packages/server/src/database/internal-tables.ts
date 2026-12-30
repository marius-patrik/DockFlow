/**
 * App-internal tables in the built-in database (auth, keychain, saved
 * connection passwords, per-user app data). Hidden from the Database
 * panel by default — a fresh account must not enumerate or read them
 * (audit 2026-12-27, Broken #8). Reveal requires BOTH the machine-owner
 * account (same rule as the Assistant bridge: ASSISTANT_BRIDGE_EMAIL or first
 * registered user) AND the explicit `database.showInternalTables`
 * setting read server-side from stored settings — the setting alone is
 * self-settable through the generic settings router, so it must never
 * be sufficient on its own (code review 2026-12-27, critical #3).
 * Raw SQL on the built-in connection additionally runs under the
 * restricted `dockflow_panel` role whenever internal tables are not
 * revealed, so the guard holds against arbitrary SQL, not just the
 * table-shaped endpoints.
 */
export const INTERNAL_TABLES = new Set([
  'user',
  'session',
  'account',
  'verification',
  'keychain_vaults',
  'keychain_items',
  'github_connections',
  'db_connections',
  'db_export_schedules',
  'clipboard_items',
  'browser_history',
  'browser_bookmarks',
  'browser_downloads',
  'browser_sessions',
  'document_states',
  'doc_updates',
  'doc_versions',
  'doc_snapshots',
  'audit_events',
  'jobs',
  'outbox_events',
  'outbox_deliveries',
  'pdf_annotations',
  'layouts',
  'user_settings',
  'workspace_settings',
  'conversations',
  'conversation_participants',
  'node_shares',
  'share_links',
  'documents',
  'sheets',
  'sheet_tabs',
  'sheet_cells',
  'node_comments',
  'tags',
  'node_tags',
  'chat_messages',
  'diagrams',
  'blender_scenes',
  'presentations',
  'sheet_workbooks',
  'cad_designs',
  'cad_projects',
  'git_repos',
  'git_refs',
  'music_tracks',
  'media_assets',
  'media_derivatives',
  'music_playlists',
  'music_acquisitions',
  'music_queue',
  'music_history',
  'music_stations',
  'music_podcasts',
  'music_podcast_episodes',
  'music_podcast_bookmarks',
  'video_library_items',
  'video_playlists',
  'video_bookmarks',
  'ssh_hosts',
  'user_active_host',
]);
