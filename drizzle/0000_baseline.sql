CREATE TABLE "blender_scenes" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"document" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cad_designs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"document" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"conversation_id" integer NOT NULL,
	"seq" bigint,
	"role" text NOT NULL,
	"parts" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_messages_seq_positive" CHECK ("chat_messages"."seq" is null or "chat_messages"."seq" > 0)
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"model" text,
	"kind" text DEFAULT 'chat' NOT NULL,
	"agent_id" text,
	"last_seq" bigint DEFAULT 0 NOT NULL,
	"last_read_seq" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversations_seq_cursor_range" CHECK ("conversations"."last_seq" >= 0 and "conversations"."last_read_seq" >= 0 and "conversations"."last_read_seq" <= "conversations"."last_seq")
);
--> statement-breakpoint
CREATE TABLE "db_connections" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"engine" text NOT NULL,
	"host" text,
	"port" integer,
	"database" text,
	"username" text,
	"password_encrypted" text,
	"ssl" boolean DEFAULT false NOT NULL,
	"file_path" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "diagrams" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "illustrator_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"document" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "layouts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_acquisitions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"input" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"error" text,
	"track_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_blocks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"blocked_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_follows" (
	"id" serial PRIMARY KEY NOT NULL,
	"follower_id" text NOT NULL,
	"followee_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"track_id" integer,
	"title" text NOT NULL,
	"artist" text DEFAULT '' NOT NULL,
	"album" text DEFAULT '' NOT NULL,
	"artwork_url" text,
	"context_label" text DEFAULT '' NOT NULL,
	"played_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_playlist_items" (
	"playlist_id" integer NOT NULL,
	"track_id" integer NOT NULL,
	"position" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "music_playlist_items_playlist_id_position_pk" PRIMARY KEY("playlist_id","position"),
	CONSTRAINT "music_playlist_items_position_nonneg" CHECK ("music_playlist_items"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "music_playlists" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"track_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"kind" text DEFAULT 'manual' NOT NULL,
	"rules" jsonb,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_podcast_bookmarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"episode_id" integer NOT NULL,
	"position_sec" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_podcast_episodes" (
	"id" serial PRIMARY KEY NOT NULL,
	"podcast_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"guid" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"audio_url" text NOT NULL,
	"audio_type" text DEFAULT '' NOT NULL,
	"duration_sec" integer,
	"published_at" timestamp with time zone,
	"episode_no" integer,
	"season_no" integer,
	"chapters_url" text DEFAULT '' NOT NULL,
	"transcript_url" text DEFAULT '' NOT NULL,
	"position_sec" integer DEFAULT 0 NOT NULL,
	"played" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_podcasts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"feed_url" text NOT NULL,
	"title" text NOT NULL,
	"author" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"artwork_url" text DEFAULT '' NOT NULL,
	"language" text DEFAULT '' NOT NULL,
	"website" text DEFAULT '' NOT NULL,
	"last_fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_queue" (
	"user_id" text PRIMARY KEY NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"current_index" integer DEFAULT -1 NOT NULL,
	"context_label" text DEFAULT '' NOT NULL,
	"shuffle" boolean DEFAULT false NOT NULL,
	"repeat" text DEFAULT 'off' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"reporter_id" text NOT NULL,
	"share_id" integer,
	"comment_id" integer,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_share_comments" (
	"id" serial PRIMARY KEY NOT NULL,
	"share_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"body" text NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_share_likes" (
	"id" serial PRIMARY KEY NOT NULL,
	"share_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_shares" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"artist" text DEFAULT '' NOT NULL,
	"album" text DEFAULT '' NOT NULL,
	"artwork_url" text,
	"start_sec" integer DEFAULT 0 NOT NULL,
	"tracks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"visibility" text DEFAULT 'link' NOT NULL,
	"expires_at" timestamp with time zone,
	"revoked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "music_shares_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "music_social_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"profile_public" boolean DEFAULT false NOT NULL,
	"show_top_artists" boolean DEFAULT false NOT NULL,
	"show_recent_plays" boolean DEFAULT false NOT NULL,
	"show_public_playlists" boolean DEFAULT false NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_stations" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"stream_url" text NOT NULL,
	"homepage" text DEFAULT '' NOT NULL,
	"favicon" text DEFAULT '' NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"language" text DEFAULT '' NOT NULL,
	"tags" text DEFAULT '' NOT NULL,
	"codec" text DEFAULT '' NOT NULL,
	"bitrate" integer DEFAULT 0 NOT NULL,
	"source" text DEFAULT 'custom' NOT NULL,
	"external_id" text DEFAULT '' NOT NULL,
	"favourite" boolean DEFAULT false NOT NULL,
	"play_count" integer DEFAULT 0 NOT NULL,
	"last_played_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_tracks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"artist" text DEFAULT '' NOT NULL,
	"album" text DEFAULT '' NOT NULL,
	"duration_ms" integer,
	"isrc" text,
	"artwork_url" text,
	"preview_url" text,
	"residency" text DEFAULT 'remote' NOT NULL,
	"location" text,
	"format" text,
	"size_bytes" bigint,
	"source" text DEFAULT 'catalogue' NOT NULL,
	"external_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"favourite" boolean DEFAULT false NOT NULL,
	"album_artist" text DEFAULT '' NOT NULL,
	"composer" text DEFAULT '' NOT NULL,
	"genre" text DEFAULT '' NOT NULL,
	"year" integer,
	"track_no" integer,
	"disc_no" integer,
	"rating" integer DEFAULT 0 NOT NULL,
	"bpm" integer,
	"musical_key" text DEFAULT '' NOT NULL,
	"extended_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"file_metadata" jsonb,
	"loudness_lufs" real,
	"true_peak_db" real,
	"energy" real,
	"danceability" real,
	"valence" real,
	"analysis" jsonb,
	"analyzed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "music_tracks_size_bytes_nonneg" CHECK ("music_tracks"."size_bytes" is null or "music_tracks"."size_bytes" >= 0),
	CONSTRAINT "music_tracks_rating_range" CHECK ("music_tracks"."rating" between 0 and 5)
);
--> statement-breakpoint
CREATE TABLE "presentations" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"deck" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sheet_workbooks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"workbook" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ssh_hosts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"hostname" text NOT NULL,
	"username" text,
	"port" integer DEFAULT 22 NOT NULL,
	"identity_file" text,
	"proxy_jump" text,
	"default_path" text,
	"ssh_alias" text,
	"auth_method" text DEFAULT 'agent' NOT NULL,
	"credential_item_id" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ssh_hosts_port_range" CHECK ("ssh_hosts"."port" between 1 and 65535)
);
--> statement-breakpoint
CREATE TABLE "user_active_host" (
	"user_id" text PRIMARY KEY NOT NULL,
	"host_id" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "video_bookmarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"path" text NOT NULL,
	"position_sec" integer NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "video_library_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"path" text NOT NULL,
	"title" text NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"year" integer,
	"season" integer,
	"episode" integer,
	"duration_sec" integer,
	"size_bytes" bigint,
	"container" text,
	"video_codec" text,
	"width" integer,
	"height" integer,
	"tags" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"watched" boolean DEFAULT false NOT NULL,
	"favourite" boolean DEFAULT false NOT NULL,
	"rating" integer DEFAULT 0 NOT NULL,
	"play_count" integer DEFAULT 0 NOT NULL,
	"position_sec" integer DEFAULT 0 NOT NULL,
	"last_played_at" timestamp with time zone,
	"missing" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_library_items_size_bytes_nonneg" CHECK ("video_library_items"."size_bytes" is null or "video_library_items"."size_bytes" >= 0),
	CONSTRAINT "video_library_items_rating_range" CHECK ("video_library_items"."rating" between 0 and 5)
);
--> statement-breakpoint
CREATE TABLE "video_playlist_items" (
	"playlist_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"position" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_playlist_items_playlist_id_position_pk" PRIMARY KEY("playlist_id","position"),
	CONSTRAINT "video_playlist_items_position_nonneg" CHECK ("video_playlist_items"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "video_playlists" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"item_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"smart_rules" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text,
	"actor_type" text NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"entity_type" text,
	"entity_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"request_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_events_actor_type" CHECK ("audit_events"."actor_type" in ('user', 'token', 'system'))
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "outbox_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text,
	"topic" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	CONSTRAINT "outbox_events_attempts_nonnegative" CHECK ("outbox_events"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "blobs" (
	"sha256" text PRIMARY KEY NOT NULL,
	"size_bytes" bigint NOT NULL,
	"content_type" text,
	"storage_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blobs_sha256_hex" CHECK ("blobs"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "blobs_size_nonnegative" CHECK ("blobs"."size_bytes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "file_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"blob_sha" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_versions_version_positive" CHECK ("file_versions"."version_no" >= 1)
);
--> statement-breakpoint
CREATE TABLE "media_derivatives" (
	"id" uuid PRIMARY KEY NOT NULL,
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"blob_sha" text NOT NULL,
	"recipe_version" integer DEFAULT 1 NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_derivatives_kind_kebab" CHECK ("media_derivatives"."kind" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "media_derivatives_recipe_positive" CHECK ("media_derivatives"."recipe_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "browser_bookmarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"favicon_url" text,
	"folder" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "browser_downloads" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"url" text NOT NULL,
	"filename" text NOT NULL,
	"path" text NOT NULL,
	"mime_type" text,
	"size_bytes" bigint,
	"status" text DEFAULT 'downloading' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "browser_downloads_size_bytes_nonneg" CHECK ("browser_downloads"."size_bytes" is null or "browser_downloads"."size_bytes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "browser_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"favicon_url" text,
	"visit_count" integer DEFAULT 1 NOT NULL,
	"last_visited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "browser_sessions" (
	"user_id" text PRIMARY KEY NOT NULL,
	"tabs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"restore_on_launch" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clipboard_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text DEFAULT 'text' NOT NULL,
	"text" text,
	"html" text,
	"image_data_url" text,
	"preview" text DEFAULT '' NOT NULL,
	"source" text,
	"pinned" boolean DEFAULT false NOT NULL,
	"hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_states" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"file_key" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"mode" text DEFAULT 'wysiwyg' NOT NULL,
	"content" jsonb,
	"source_text" text,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "github_connections" (
	"user_id" text PRIMARY KEY NOT NULL,
	"github_id" bigint,
	"login" text NOT NULL,
	"hostname" text DEFAULT 'github.com' NOT NULL,
	"avatar_url" text,
	"token_encrypted" text NOT NULL,
	"scopes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"actor_id" text NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "idempotency_keys_actor_id_key_pk" PRIMARY KEY("actor_id","key"),
	CONSTRAINT "idempotency_keys_status_check" CHECK ("idempotency_keys"."status" IN ('in_progress', 'completed')),
	CONSTRAINT "idempotency_keys_actor_check" CHECK (length("idempotency_keys"."actor_id") > 0),
	CONSTRAINT "idempotency_keys_key_check" CHECK (length("idempotency_keys"."key") BETWEEN 1 AND 255),
	CONSTRAINT "idempotency_keys_hash_check" CHECK ("idempotency_keys"."request_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "idempotency_keys_response_check" CHECK (("idempotency_keys"."status" = 'completed') = ("idempotency_keys"."response" IS NOT NULL)),
	CONSTRAINT "idempotency_keys_expiry_check" CHECK ("idempotency_keys"."expires_at" > "idempotency_keys"."created_at")
);
--> statement-breakpoint
CREATE TABLE "keychain_items" (
	"id" text PRIMARY KEY NOT NULL,
	"vault_id" text NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"username" text DEFAULT '' NOT NULL,
	"urls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"folder" text DEFAULT '' NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"favourite" boolean DEFAULT false NOT NULL,
	"encrypted_payload" text NOT NULL,
	"trashed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "keychain_vaults" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kdf_salt" text NOT NULL,
	"kdf_params" jsonb NOT NULL,
	"wrapped_key" text NOT NULL,
	"recovery_salt" text NOT NULL,
	"recovery_wrapped_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "keychain_vaults_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "mcp_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"prefix" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "mcp_tokens_name_nonempty" CHECK (length(trim("mcp_tokens"."name")) > 0),
	CONSTRAINT "mcp_tokens_hash_sha256" CHECK ("mcp_tokens"."token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "nodes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"parent_id" uuid,
	"kind" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nodes_kind_nonempty" CHECK (length(trim("nodes"."kind")) > 0),
	CONSTRAINT "nodes_version_positive" CHECK ("nodes"."version" >= 1),
	CONSTRAINT "nodes_not_own_parent" CHECK ("nodes"."parent_id" is null or "nodes"."parent_id" <> "nodes"."id")
);
--> statement-breakpoint
CREATE TABLE "pdf_annotations" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"file_key" text NOT NULL,
	"page" integer NOT NULL,
	"type" text NOT NULL,
	"rects" jsonb NOT NULL,
	"rotation" integer DEFAULT 0 NOT NULL,
	"color" text DEFAULT 'yellow' NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_members_workspace_id_user_id_pk" PRIMARY KEY("workspace_id","user_id"),
	CONSTRAINT "workspace_members_role" CHECK ("workspace_members"."role" in ('owner', 'admin', 'member'))
);
--> statement-breakpoint
ALTER TABLE "workspace_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "workspaces_name_nonempty" CHECK (length(btrim("workspaces"."name")) > 0),
	CONSTRAINT "workspaces_slug_kebab" CHECK ("workspaces"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "search_chunks" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "search_chunks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"chunk_index" integer NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text NOT NULL,
	"search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(body, '')), 'B')) STORED,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_chunks_chunk_index_nonnegative" CHECK ("search_chunks"."chunk_index" >= 0),
	CONSTRAINT "search_chunks_body_nonempty" CHECK (length("search_chunks"."body") > 0)
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passkey" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"public_key" text NOT NULL,
	"user_id" text NOT NULL,
	"credential_id" text NOT NULL,
	"counter" integer NOT NULL,
	"device_type" text NOT NULL,
	"backed_up" boolean NOT NULL,
	"transports" text,
	"created_at" timestamp,
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "two_factor" (
	"id" text PRIMARY KEY NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"user_id" text NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"host_access" boolean DEFAULT false NOT NULL,
	"two_factor_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blender_scenes" ADD CONSTRAINT "blender_scenes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cad_designs" ADD CONSTRAINT "cad_designs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "db_connections" ADD CONSTRAINT "db_connections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diagrams" ADD CONSTRAINT "diagrams_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "illustrator_documents" ADD CONSTRAINT "illustrator_documents_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_acquisitions" ADD CONSTRAINT "music_acquisitions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_blocks" ADD CONSTRAINT "music_blocks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_blocks" ADD CONSTRAINT "music_blocks_blocked_user_id_user_id_fk" FOREIGN KEY ("blocked_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_follows" ADD CONSTRAINT "music_follows_follower_id_user_id_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_follows" ADD CONSTRAINT "music_follows_followee_id_user_id_fk" FOREIGN KEY ("followee_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_history" ADD CONSTRAINT "music_history_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_playlist_id_music_playlists_id_fk" FOREIGN KEY ("playlist_id") REFERENCES "public"."music_playlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_track_id_music_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."music_tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_podcast_bookmarks" ADD CONSTRAINT "music_podcast_bookmarks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_podcast_bookmarks" ADD CONSTRAINT "music_podcast_bookmarks_episode_id_music_podcast_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."music_podcast_episodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ADD CONSTRAINT "music_podcast_episodes_podcast_id_music_podcasts_id_fk" FOREIGN KEY ("podcast_id") REFERENCES "public"."music_podcasts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ADD CONSTRAINT "music_podcast_episodes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_podcasts" ADD CONSTRAINT "music_podcasts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_queue" ADD CONSTRAINT "music_queue_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_reports" ADD CONSTRAINT "music_reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_reports" ADD CONSTRAINT "music_reports_share_id_music_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."music_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_reports" ADD CONSTRAINT "music_reports_comment_id_music_share_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."music_share_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_share_comments" ADD CONSTRAINT "music_share_comments_share_id_music_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."music_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_share_comments" ADD CONSTRAINT "music_share_comments_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_share_likes" ADD CONSTRAINT "music_share_likes_share_id_music_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."music_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_share_likes" ADD CONSTRAINT "music_share_likes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_shares" ADD CONSTRAINT "music_shares_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_social_profiles" ADD CONSTRAINT "music_social_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_stations" ADD CONSTRAINT "music_stations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD CONSTRAINT "sheet_workbooks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ssh_hosts" ADD CONSTRAINT "ssh_hosts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_active_host" ADD CONSTRAINT "user_active_host_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_active_host" ADD CONSTRAINT "user_active_host_host_id_ssh_hosts_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."ssh_hosts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_bookmarks" ADD CONSTRAINT "video_bookmarks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_playlist_id_video_playlists_id_fk" FOREIGN KEY ("playlist_id") REFERENCES "public"."video_playlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_item_id_video_library_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."video_library_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playlists" ADD CONSTRAINT "video_playlists_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_blob_sha_blobs_sha256_fk" FOREIGN KEY ("blob_sha") REFERENCES "public"."blobs"("sha256") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_blob_sha_blobs_sha256_fk" FOREIGN KEY ("blob_sha") REFERENCES "public"."blobs"("sha256") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "browser_bookmarks" ADD CONSTRAINT "browser_bookmarks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "browser_downloads" ADD CONSTRAINT "browser_downloads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "browser_history" ADD CONSTRAINT "browser_history_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "browser_sessions" ADD CONSTRAINT "browser_sessions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clipboard_items" ADD CONSTRAINT "clipboard_items_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_states" ADD CONSTRAINT "document_states_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_connections" ADD CONSTRAINT "github_connections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keychain_items" ADD CONSTRAINT "keychain_items_vault_id_keychain_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."keychain_vaults"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keychain_items" ADD CONSTRAINT "keychain_items_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keychain_vaults" ADD CONSTRAINT "keychain_vaults_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_parent_id_nodes_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD CONSTRAINT "pdf_annotations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blender_scenes_user_updated_idx" ON "blender_scenes" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "cad_designs_user_updated_idx" ON "cad_designs" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "chat_messages_conversation_seq_idx" ON "chat_messages" USING btree ("conversation_id","seq");--> statement-breakpoint
CREATE INDEX "conversations_user_updated_idx" ON "conversations" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "db_connections_user_idx" ON "db_connections" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "diagrams_user_updated_idx" ON "diagrams" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "illustrator_documents_user_updated_idx" ON "illustrator_documents" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "music_acquisitions_user_status_idx" ON "music_acquisitions" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "music_blocks_pair_idx" ON "music_blocks" USING btree ("user_id","blocked_user_id");--> statement-breakpoint
CREATE INDEX "music_blocks_blocked_idx" ON "music_blocks" USING btree ("blocked_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "music_follows_pair_idx" ON "music_follows" USING btree ("follower_id","followee_id");--> statement-breakpoint
CREATE INDEX "music_follows_followee_idx" ON "music_follows" USING btree ("followee_id");--> statement-breakpoint
CREATE INDEX "music_history_user_played_idx" ON "music_history" USING btree ("user_id","played_at");--> statement-breakpoint
CREATE UNIQUE INDEX "music_playlist_items_playlist_track_idx" ON "music_playlist_items" USING btree ("playlist_id","track_id");--> statement-breakpoint
CREATE INDEX "music_playlist_items_track_idx" ON "music_playlist_items" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "music_playlists_user_updated_idx" ON "music_playlists" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "music_podcast_bookmarks_episode_idx" ON "music_podcast_bookmarks" USING btree ("episode_id");--> statement-breakpoint
CREATE INDEX "music_podcast_bookmarks_user_idx" ON "music_podcast_bookmarks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "music_podcast_episodes_podcast_idx" ON "music_podcast_episodes" USING btree ("podcast_id");--> statement-breakpoint
CREATE INDEX "music_podcast_episodes_user_idx" ON "music_podcast_episodes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "music_podcasts_user_idx" ON "music_podcasts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "music_reports_reporter_idx" ON "music_reports" USING btree ("reporter_id");--> statement-breakpoint
CREATE INDEX "music_reports_share_idx" ON "music_reports" USING btree ("share_id");--> statement-breakpoint
CREATE INDEX "music_reports_comment_idx" ON "music_reports" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "music_share_comments_share_created_idx" ON "music_share_comments" USING btree ("share_id","created_at");--> statement-breakpoint
CREATE INDEX "music_share_comments_user_idx" ON "music_share_comments" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "music_share_likes_pair_idx" ON "music_share_likes" USING btree ("share_id","user_id");--> statement-breakpoint
CREATE INDEX "music_share_likes_user_idx" ON "music_share_likes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "music_shares_user_created_idx" ON "music_shares" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "music_stations_user_idx" ON "music_stations" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "music_tracks_user_created_idx" ON "music_tracks" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "music_tracks_user_title_idx" ON "music_tracks" USING btree ("user_id","title");--> statement-breakpoint
CREATE INDEX "music_tracks_user_artist_idx" ON "music_tracks" USING btree ("user_id","artist");--> statement-breakpoint
CREATE INDEX "presentations_user_updated_idx" ON "presentations" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "sheet_workbooks_user_updated_idx" ON "sheet_workbooks" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "ssh_hosts_user_idx" ON "ssh_hosts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_active_host_host_idx" ON "user_active_host" USING btree ("host_id");--> statement-breakpoint
CREATE INDEX "video_bookmarks_user_path_idx" ON "video_bookmarks" USING btree ("user_id","path");--> statement-breakpoint
CREATE INDEX "video_library_items_user_updated_idx" ON "video_library_items" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "video_playlist_items_playlist_item_idx" ON "video_playlist_items" USING btree ("playlist_id","item_id");--> statement-breakpoint
CREATE INDEX "video_playlist_items_item_idx" ON "video_playlist_items" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "video_playlists_user_updated_idx" ON "video_playlists" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "audit_events_user_created_idx" ON "audit_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_entity_idx" ON "audit_events" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "outbox_events_user_idx" ON "outbox_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "outbox_events_pending_idx" ON "outbox_events" USING btree ("created_at") WHERE "outbox_events"."delivered_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "blobs_storage_key_unique" ON "blobs" USING btree ("storage_key");--> statement-breakpoint
CREATE UNIQUE INDEX "file_versions_node_version_unique" ON "file_versions" USING btree ("node_id","version_no");--> statement-breakpoint
CREATE INDEX "file_versions_blob_idx" ON "file_versions" USING btree ("blob_sha");--> statement-breakpoint
CREATE INDEX "file_versions_workspace_idx" ON "file_versions" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "file_versions_created_by_idx" ON "file_versions" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "media_derivatives_node_kind_recipe_unique" ON "media_derivatives" USING btree ("node_id","kind","recipe_version");--> statement-breakpoint
CREATE INDEX "media_derivatives_blob_idx" ON "media_derivatives" USING btree ("blob_sha");--> statement-breakpoint
CREATE INDEX "media_derivatives_workspace_idx" ON "media_derivatives" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "browser_bookmarks_user_idx" ON "browser_bookmarks" USING btree ("user_id","sort_order");--> statement-breakpoint
CREATE INDEX "browser_downloads_user_idx" ON "browser_downloads" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "browser_history_user_idx" ON "browser_history" USING btree ("user_id","last_visited_at");--> statement-breakpoint
CREATE INDEX "browser_history_user_url_idx" ON "browser_history" USING btree ("user_id","url");--> statement-breakpoint
CREATE INDEX "clipboard_items_user_idx" ON "clipboard_items" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "clipboard_items_user_hash_idx" ON "clipboard_items" USING btree ("user_id","hash");--> statement-breakpoint
CREATE UNIQUE INDEX "document_states_user_file_idx" ON "document_states" USING btree ("user_id","file_key");--> statement-breakpoint
CREATE INDEX "document_states_user_idx" ON "document_states" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idempotency_keys_expires_idx" ON "idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "keychain_items_user_idx" ON "keychain_items" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "keychain_items_vault_idx" ON "keychain_items" USING btree ("vault_id");--> statement-breakpoint
CREATE INDEX "mcp_tokens_user_idx" ON "mcp_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_tokens_hash_idx" ON "mcp_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "nodes_parent_idx" ON "nodes" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "nodes_owner_parent_idx" ON "nodes" USING btree ("owner_id","parent_id");--> statement-breakpoint
CREATE INDEX "nodes_owner_kind_idx" ON "nodes" USING btree ("owner_id","kind");--> statement-breakpoint
CREATE INDEX "pdf_annotations_user_file_idx" ON "pdf_annotations" USING btree ("user_id","file_key");--> statement-breakpoint
CREATE INDEX "workspace_members_user_idx" ON "workspace_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "workspace_members_workspace_idx" ON "workspace_members" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_owner_slug_idx" ON "workspaces" USING btree ("owner_id","slug");--> statement-breakpoint
CREATE INDEX "workspaces_owner_idx" ON "workspaces" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "search_chunks_entity_chunk_idx" ON "search_chunks" USING btree ("user_id","entity_type","entity_id","chunk_index");--> statement-breakpoint
CREATE INDEX "search_chunks_vector_gin_idx" ON "search_chunks" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "search_chunks_user_entity_idx" ON "search_chunks" USING btree ("user_id","entity_type");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_userId_idx" ON "passkey" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_credentialID_idx" ON "passkey" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "twoFactor_userId_idx" ON "two_factor" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "twoFactor_secret_idx" ON "two_factor" USING btree ("secret");--> statement-breakpoint
CREATE UNIQUE INDEX "user_email_lower_idx" ON "user" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE POLICY "workspace_members_self_select" ON "workspace_members" AS PERMISSIVE FOR SELECT TO public USING ("workspace_members"."user_id" = nullif(current_setting('app.user_id', true), ''));--> statement-breakpoint
CREATE POLICY "workspace_members_admin_all" ON "workspace_members" AS PERMISSIVE FOR ALL TO public USING (exists (
        select 1 from workspace_members m
        where m.workspace_id = "workspace_members"."workspace_id"
          and m.user_id = nullif(current_setting('app.user_id', true), '')
          and m.role in ('owner', 'admin')
      )) WITH CHECK (exists (
        select 1 from workspace_members m
        where m.workspace_id = "workspace_members"."workspace_id"
          and m.user_id = nullif(current_setting('app.user_id', true), '')
          and m.role in ('owner', 'admin')
      ));--> statement-breakpoint
CREATE POLICY "workspaces_owner_all" ON "workspaces" AS PERMISSIVE FOR ALL TO public USING ("workspaces"."owner_id" = nullif(current_setting('app.user_id', true), '')) WITH CHECK ("workspaces"."owner_id" = nullif(current_setting('app.user_id', true), ''));--> statement-breakpoint
CREATE POLICY "workspaces_member_select" ON "workspaces" AS PERMISSIVE FOR SELECT TO public USING (exists (
        select 1 from workspace_members m
        where m.workspace_id = "workspaces"."id" and m.user_id = nullif(current_setting('app.user_id', true), '')
      ));