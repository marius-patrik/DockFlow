ALTER TABLE "account" ALTER COLUMN "access_token_expires_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "refresh_token_expires_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "account" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "passkey" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session" ALTER COLUMN "expires_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "session" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "two_factor" ALTER COLUMN "locked_until" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "updated_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "expires_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone;--> statement-breakpoint
ALTER TABLE "verification" ALTER COLUMN "updated_at" SET DEFAULT now();;--> statement-breakpoint
CREATE OR REPLACE FUNCTION dockflow_set_updated_at() RETURNS trigger AS $$
BEGIN
  IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS account_set_updated_at ON "account";
CREATE TRIGGER account_set_updated_at BEFORE UPDATE ON "account" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS blender_scenes_set_updated_at ON "blender_scenes";
CREATE TRIGGER blender_scenes_set_updated_at BEFORE UPDATE ON "blender_scenes" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS browser_bookmarks_set_updated_at ON "browser_bookmarks";
CREATE TRIGGER browser_bookmarks_set_updated_at BEFORE UPDATE ON "browser_bookmarks" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS browser_sessions_set_updated_at ON "browser_sessions";
CREATE TRIGGER browser_sessions_set_updated_at BEFORE UPDATE ON "browser_sessions" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS cad_designs_set_updated_at ON "cad_designs";
CREATE TRIGGER cad_designs_set_updated_at BEFORE UPDATE ON "cad_designs" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS clipboard_items_set_updated_at ON "clipboard_items";
CREATE TRIGGER clipboard_items_set_updated_at BEFORE UPDATE ON "clipboard_items" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS conversations_set_updated_at ON "conversations";
CREATE TRIGGER conversations_set_updated_at BEFORE UPDATE ON "conversations" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS db_connections_set_updated_at ON "db_connections";
CREATE TRIGGER db_connections_set_updated_at BEFORE UPDATE ON "db_connections" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS diagrams_set_updated_at ON "diagrams";
CREATE TRIGGER diagrams_set_updated_at BEFORE UPDATE ON "diagrams" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS document_states_set_updated_at ON "document_states";
CREATE TRIGGER document_states_set_updated_at BEFORE UPDATE ON "document_states" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS github_connections_set_updated_at ON "github_connections";
CREATE TRIGGER github_connections_set_updated_at BEFORE UPDATE ON "github_connections" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS illustrator_documents_set_updated_at ON "illustrator_documents";
CREATE TRIGGER illustrator_documents_set_updated_at BEFORE UPDATE ON "illustrator_documents" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS keychain_items_set_updated_at ON "keychain_items";
CREATE TRIGGER keychain_items_set_updated_at BEFORE UPDATE ON "keychain_items" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS keychain_vaults_set_updated_at ON "keychain_vaults";
CREATE TRIGGER keychain_vaults_set_updated_at BEFORE UPDATE ON "keychain_vaults" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS layouts_set_updated_at ON "layouts";
CREATE TRIGGER layouts_set_updated_at BEFORE UPDATE ON "layouts" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS music_acquisitions_set_updated_at ON "music_acquisitions";
CREATE TRIGGER music_acquisitions_set_updated_at BEFORE UPDATE ON "music_acquisitions" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS music_playlists_set_updated_at ON "music_playlists";
CREATE TRIGGER music_playlists_set_updated_at BEFORE UPDATE ON "music_playlists" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS music_queue_set_updated_at ON "music_queue";
CREATE TRIGGER music_queue_set_updated_at BEFORE UPDATE ON "music_queue" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS music_social_profiles_set_updated_at ON "music_social_profiles";
CREATE TRIGGER music_social_profiles_set_updated_at BEFORE UPDATE ON "music_social_profiles" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS nodes_set_updated_at ON "nodes";
CREATE TRIGGER nodes_set_updated_at BEFORE UPDATE ON "nodes" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS pdf_annotations_set_updated_at ON "pdf_annotations";
CREATE TRIGGER pdf_annotations_set_updated_at BEFORE UPDATE ON "pdf_annotations" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS presentations_set_updated_at ON "presentations";
CREATE TRIGGER presentations_set_updated_at BEFORE UPDATE ON "presentations" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS search_chunks_set_updated_at ON "search_chunks";
CREATE TRIGGER search_chunks_set_updated_at BEFORE UPDATE ON "search_chunks" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS service_keys_set_updated_at ON "service_keys";
CREATE TRIGGER service_keys_set_updated_at BEFORE UPDATE ON "service_keys" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS session_set_updated_at ON "session";
CREATE TRIGGER session_set_updated_at BEFORE UPDATE ON "session" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS sheet_workbooks_set_updated_at ON "sheet_workbooks";
CREATE TRIGGER sheet_workbooks_set_updated_at BEFORE UPDATE ON "sheet_workbooks" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS ssh_hosts_set_updated_at ON "ssh_hosts";
CREATE TRIGGER ssh_hosts_set_updated_at BEFORE UPDATE ON "ssh_hosts" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS user_set_updated_at ON "user";
CREATE TRIGGER user_set_updated_at BEFORE UPDATE ON "user" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS user_active_host_set_updated_at ON "user_active_host";
CREATE TRIGGER user_active_host_set_updated_at BEFORE UPDATE ON "user_active_host" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS user_settings_set_updated_at ON "user_settings";
CREATE TRIGGER user_settings_set_updated_at BEFORE UPDATE ON "user_settings" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS verification_set_updated_at ON "verification";
CREATE TRIGGER verification_set_updated_at BEFORE UPDATE ON "verification" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS video_library_items_set_updated_at ON "video_library_items";
CREATE TRIGGER video_library_items_set_updated_at BEFORE UPDATE ON "video_library_items" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS video_playlists_set_updated_at ON "video_playlists";
CREATE TRIGGER video_playlists_set_updated_at BEFORE UPDATE ON "video_playlists" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS workspaces_set_updated_at ON "workspaces";
CREATE TRIGGER workspaces_set_updated_at BEFORE UPDATE ON "workspaces" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS host_capability_grants_set_updated_at ON "host_capability_grants";
CREATE TRIGGER host_capability_grants_set_updated_at BEFORE UPDATE ON "host_capability_grants" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
