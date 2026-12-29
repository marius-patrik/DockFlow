CREATE TABLE "music_playlist_items" (
	"playlist_id" integer NOT NULL,
	"track_id" integer NOT NULL,
	"position" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "music_playlist_items_playlist_id_position_pk" PRIMARY KEY("playlist_id","position"),
	CONSTRAINT "music_playlist_items_position_nonneg" CHECK ("music_playlist_items"."position" >= 0)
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
ALTER TABLE "blender_scenes" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "cad_designs" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "illustrator_documents" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "presentations" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "document_states" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_playlist_id_music_playlists_id_fk" FOREIGN KEY ("playlist_id") REFERENCES "public"."music_playlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_track_id_music_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."music_tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_playlist_id_video_playlists_id_fk" FOREIGN KEY ("playlist_id") REFERENCES "public"."video_playlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_item_id_video_library_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."video_library_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_parent_id_nodes_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "music_playlist_items_playlist_track_idx" ON "music_playlist_items" USING btree ("playlist_id","track_id");--> statement-breakpoint
CREATE INDEX "music_playlist_items_track_idx" ON "music_playlist_items" USING btree ("track_id");--> statement-breakpoint
CREATE UNIQUE INDEX "video_playlist_items_playlist_item_idx" ON "video_playlist_items" USING btree ("playlist_id","item_id");--> statement-breakpoint
CREATE INDEX "video_playlist_items_item_idx" ON "video_playlist_items" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "mcp_tokens_user_idx" ON "mcp_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_tokens_hash_idx" ON "mcp_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "nodes_parent_idx" ON "nodes" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "nodes_owner_parent_idx" ON "nodes" USING btree ("owner_id","parent_id");--> statement-breakpoint
CREATE INDEX "nodes_owner_kind_idx" ON "nodes" USING btree ("owner_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "search_chunks_entity_chunk_idx" ON "search_chunks" USING btree ("user_id","entity_type","entity_id","chunk_index");--> statement-breakpoint
CREATE INDEX "search_chunks_vector_gin_idx" ON "search_chunks" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "search_chunks_user_entity_idx" ON "search_chunks" USING btree ("user_id","entity_type");--> statement-breakpoint
ALTER TABLE "blender_scenes" ADD CONSTRAINT "blender_scenes_schema_version_positive" CHECK ("blender_scenes"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "cad_designs" ADD CONSTRAINT "cad_designs_schema_version_positive" CHECK ("cad_designs"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "illustrator_documents" ADD CONSTRAINT "illustrator_documents_schema_version_positive" CHECK ("illustrator_documents"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_schema_version_positive" CHECK ("layouts"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_schema_version_positive" CHECK ("presentations"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD CONSTRAINT "sheet_workbooks_schema_version_positive" CHECK ("sheet_workbooks"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_schema_version_positive" CHECK ("user_settings"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "document_states" ADD CONSTRAINT "document_states_schema_version_positive" CHECK ("document_states"."schema_version" >= 1);