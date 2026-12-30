-- PLAN row 10 (database.md §14): close the last status/kind/source
-- column, music_tracks.source, with a CHECK over the closed
-- provenance set every writer uses (MUSIC_TRACK_SOURCES in
-- packages/client/src/db/tables/music-tracks.ts). Legacy values
-- outside the set normalize to the column default, mirroring 0024.
UPDATE "music_tracks" SET "source" = 'catalogue' WHERE "source" NOT IN ('catalogue', 'upload', 'scan', 'workspace', 'ssh-host', 'client-device', 'creation', 'shared', 'backup-restore', 'magnet', 'youtube', 'http');--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_source" CHECK ("music_tracks"."source" in ('catalogue', 'upload', 'scan', 'workspace', 'ssh-host', 'client-device', 'creation', 'shared', 'backup-restore', 'magnet', 'youtube', 'http'));
