-- Expand step (DB-8, #323): nullable blob_sha references on music/video
-- rows. location/path stay the read paths; registration backfills
-- blob_sha, and the contract step drops the path columns only once no
-- running version reads them. Backward-compatible with the previous
-- app version (new columns are nullable and unread by it).
ALTER TABLE "music_tracks" ADD COLUMN "blob_sha" text;--> statement-breakpoint
ALTER TABLE "video_library_items" ADD COLUMN "blob_sha" text;--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_blob_sha_blobs_sha256_fk" FOREIGN KEY ("blob_sha") REFERENCES "public"."blobs"("sha256") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_blob_sha_blobs_sha256_fk" FOREIGN KEY ("blob_sha") REFERENCES "public"."blobs"("sha256") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "music_tracks_blob_idx" ON "music_tracks" USING btree ("blob_sha");--> statement-breakpoint
CREATE INDEX "video_library_items_blob_idx" ON "video_library_items" USING btree ("blob_sha");