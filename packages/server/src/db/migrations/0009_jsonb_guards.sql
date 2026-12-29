ALTER TABLE "audit_events" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "media_derivatives" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "browser_sessions" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "keychain_items" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "keychain_vaults" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "music_playlists" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "music_queue" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "music_shares" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "music_tracks" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "video_library_items" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "video_playlists" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX "keychain_items_urls_gin_idx" ON "keychain_items" USING gin ("urls" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "keychain_items_tags_gin_idx" ON "keychain_items" USING gin ("tags" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "music_playlists_track_ids_gin_idx" ON "music_playlists" USING gin ("track_ids" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "music_tracks_extended_metadata_gin_idx" ON "music_tracks" USING gin ("extended_metadata" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "video_library_items_tags_gin_idx" ON "video_library_items" USING gin ("tags" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "video_playlists_item_ids_gin_idx" ON "video_playlists" USING gin ("item_ids" jsonb_path_ops);--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_schema_version_positive" CHECK ("audit_events"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_metadata_size_cap" CHECK ("audit_events"."metadata" is null or pg_column_size("audit_events"."metadata") <= 262144);--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_schema_version_positive" CHECK ("outbox_events"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_payload_size_cap" CHECK ("outbox_events"."payload" is null or pg_column_size("outbox_events"."payload") <= 262144);--> statement-breakpoint
ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_schema_version_positive" CHECK ("media_derivatives"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_metadata_size_cap" CHECK ("media_derivatives"."metadata" is null or pg_column_size("media_derivatives"."metadata") <= 262144);--> statement-breakpoint
ALTER TABLE "browser_sessions" ADD CONSTRAINT "browser_sessions_schema_version_positive" CHECK ("browser_sessions"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "browser_sessions" ADD CONSTRAINT "browser_sessions_tabs_size_cap" CHECK ("browser_sessions"."tabs" is null or pg_column_size("browser_sessions"."tabs") <= 1048576);--> statement-breakpoint
ALTER TABLE "document_states" ADD CONSTRAINT "document_states_content_size_cap" CHECK ("document_states"."content" is null or pg_column_size("document_states"."content") <= 33554432);--> statement-breakpoint
ALTER TABLE "document_states" ADD CONSTRAINT "document_states_settings_size_cap" CHECK ("document_states"."settings" is null or pg_column_size("document_states"."settings") <= 1048576);--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_schema_version_positive" CHECK ("idempotency_keys"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_response_size_cap" CHECK ("idempotency_keys"."response" is null or pg_column_size("idempotency_keys"."response") <= 1048576);--> statement-breakpoint
ALTER TABLE "keychain_items" ADD CONSTRAINT "keychain_items_schema_version_positive" CHECK ("keychain_items"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "keychain_items" ADD CONSTRAINT "keychain_items_urls_size_cap" CHECK ("keychain_items"."urls" is null or pg_column_size("keychain_items"."urls") <= 262144);--> statement-breakpoint
ALTER TABLE "keychain_items" ADD CONSTRAINT "keychain_items_tags_size_cap" CHECK ("keychain_items"."tags" is null or pg_column_size("keychain_items"."tags") <= 262144);--> statement-breakpoint
ALTER TABLE "keychain_vaults" ADD CONSTRAINT "keychain_vaults_schema_version_positive" CHECK ("keychain_vaults"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "keychain_vaults" ADD CONSTRAINT "keychain_vaults_kdf_params_size_cap" CHECK ("keychain_vaults"."kdf_params" is null or pg_column_size("keychain_vaults"."kdf_params") <= 262144);--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD CONSTRAINT "pdf_annotations_schema_version_positive" CHECK ("pdf_annotations"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD CONSTRAINT "pdf_annotations_rects_size_cap" CHECK ("pdf_annotations"."rects" is null or pg_column_size("pdf_annotations"."rects") <= 262144);--> statement-breakpoint
ALTER TABLE "blender_scenes" ADD CONSTRAINT "blender_scenes_document_size_cap" CHECK ("blender_scenes"."document" is null or pg_column_size("blender_scenes"."document") <= 33554432);--> statement-breakpoint
ALTER TABLE "cad_designs" ADD CONSTRAINT "cad_designs_document_size_cap" CHECK ("cad_designs"."document" is null or pg_column_size("cad_designs"."document") <= 33554432);--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_schema_version_positive" CHECK ("chat_messages"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_parts_size_cap" CHECK ("chat_messages"."parts" is null or pg_column_size("chat_messages"."parts") <= 8388608);--> statement-breakpoint
ALTER TABLE "illustrator_documents" ADD CONSTRAINT "illustrator_documents_document_size_cap" CHECK ("illustrator_documents"."document" is null or pg_column_size("illustrator_documents"."document") <= 33554432);--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_data_size_cap" CHECK ("layouts"."data" is null or pg_column_size("layouts"."data") <= 4194304);--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_schema_version_positive" CHECK ("music_playlists"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_track_ids_size_cap" CHECK ("music_playlists"."track_ids" is null or pg_column_size("music_playlists"."track_ids") <= 4194304);--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_rules_size_cap" CHECK ("music_playlists"."rules" is null or pg_column_size("music_playlists"."rules") <= 262144);--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_details_size_cap" CHECK ("music_playlists"."details" is null or pg_column_size("music_playlists"."details") <= 4194304);--> statement-breakpoint
ALTER TABLE "music_queue" ADD CONSTRAINT "music_queue_schema_version_positive" CHECK ("music_queue"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "music_queue" ADD CONSTRAINT "music_queue_items_size_cap" CHECK ("music_queue"."items" is null or pg_column_size("music_queue"."items") <= 4194304);--> statement-breakpoint
ALTER TABLE "music_shares" ADD CONSTRAINT "music_shares_schema_version_positive" CHECK ("music_shares"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "music_shares" ADD CONSTRAINT "music_shares_tracks_size_cap" CHECK ("music_shares"."tracks" is null or pg_column_size("music_shares"."tracks") <= 4194304);--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_schema_version_positive" CHECK ("music_tracks"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_external_refs_size_cap" CHECK ("music_tracks"."external_refs" is null or pg_column_size("music_tracks"."external_refs") <= 262144);--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_extended_metadata_size_cap" CHECK ("music_tracks"."extended_metadata" is null or pg_column_size("music_tracks"."extended_metadata") <= 1048576);--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_file_metadata_size_cap" CHECK ("music_tracks"."file_metadata" is null or pg_column_size("music_tracks"."file_metadata") <= 1048576);--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_analysis_size_cap" CHECK ("music_tracks"."analysis" is null or pg_column_size("music_tracks"."analysis") <= 1048576);--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_deck_size_cap" CHECK ("presentations"."deck" is null or pg_column_size("presentations"."deck") <= 33554432);--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD CONSTRAINT "sheet_workbooks_workbook_size_cap" CHECK ("sheet_workbooks"."workbook" is null or pg_column_size("sheet_workbooks"."workbook") <= 33554432);--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_data_size_cap" CHECK ("user_settings"."data" is null or pg_column_size("user_settings"."data") <= 1048576);--> statement-breakpoint
ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_schema_version_positive" CHECK ("video_library_items"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_tags_size_cap" CHECK ("video_library_items"."tags" is null or pg_column_size("video_library_items"."tags") <= 262144);--> statement-breakpoint
ALTER TABLE "video_playlists" ADD CONSTRAINT "video_playlists_schema_version_positive" CHECK ("video_playlists"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "video_playlists" ADD CONSTRAINT "video_playlists_item_ids_size_cap" CHECK ("video_playlists"."item_ids" is null or pg_column_size("video_playlists"."item_ids") <= 4194304);--> statement-breakpoint
ALTER TABLE "video_playlists" ADD CONSTRAINT "video_playlists_smart_rules_size_cap" CHECK ("video_playlists"."smart_rules" is null or pg_column_size("video_playlists"."smart_rules") <= 262144);--> statement-breakpoint
ALTER TABLE "service_keys" ADD COLUMN "schema_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "service_keys" ADD CONSTRAINT "service_keys_schema_version_positive" CHECK ("service_keys"."schema_version" >= 1);--> statement-breakpoint
ALTER TABLE "service_keys" ADD CONSTRAINT "service_keys_config_size_cap" CHECK ("service_keys"."config" is null or pg_column_size("service_keys"."config") <= 262144);