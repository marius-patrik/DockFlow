/**
 * `updated_at` DB trigger (database.md §13): the database, not the
 * writer, maintains `updated_at`, so raw SQL, jobs and imports cannot
 * bypass it the way app-set `new Date()` / Drizzle `$onUpdate` can.
 * One shared function, one BEFORE UPDATE trigger per table carrying
 * an `updated_at` column. The trigger stamps `now()` only when the
 * writer left `updated_at` unchanged, so app writers that set it
 * explicitly (the optimistic-concurrency base returned to clients)
 * keep their value while every other writer is stamped by the DB.
 * The table list is the registry the
 * migration is generated from and the unit test checks against the
 * real schema, so a new `updated_at` table without a trigger fails.
 */
export const UPDATED_AT_TABLES = [
  'account',
  'blender_scenes',
  'browser_bookmarks',
  'browser_sessions',
  'cad_designs',
  'cad_projects',
  'clipboard_items',
  'conversation_participants',
  'conversations',
  'db_connections',
  'db_export_schedules',
  'diagrams',
  'documents',
  'document_states',
  'github_connections',
  'git_refs',
  'git_repos',
  'host_capability_grants',
  'illustrator_documents',
  'jobs',
  'keychain_items',
  'keychain_vaults',
  'layouts',
  'media_assets',
  'music_acquisitions',
  'music_playlists',
  'music_queue',
  'music_social_profiles',
  'node_comments',
  'node_shares',
  'nodes',
  'pdf_annotations',
  'plugin_scope_state',
  'presentations',
  'search_chunks',
  'service_keys',
  'session',
  'share_links',
  'sheet_cells',
  'sheet_tabs',
  'sheets',
  'sheet_workbooks',
  'ssh_hosts',
  'tags',
  'user',
  'user_active_host',
  'user_settings',
  'verification',
  'video_library_items',
  'video_playlists',
  'workspace_settings',
  'workspaces',
] as const;

export function updatedAtTriggerSql(): string {
  const statements = [
    `CREATE OR REPLACE FUNCTION public.dockflow_set_updated_at() RETURNS trigger AS $$
BEGIN
  IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql`,
    ...UPDATED_AT_TABLES.map(
      (table) =>
        `DROP TRIGGER IF EXISTS ${table}_set_updated_at ON "${table}";\n` +
        `CREATE TRIGGER ${table}_set_updated_at BEFORE UPDATE ON "${table}" ` +
        `FOR EACH ROW EXECUTE FUNCTION public.dockflow_set_updated_at()`,
    ),
  ];
  return `${statements.join(';\n--> statement-breakpoint\n')};`;
}
