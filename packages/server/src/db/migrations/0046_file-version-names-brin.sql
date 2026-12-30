-- expand: file_versions.name (database.md §10 named versions, matching
-- doc_versions.name) + BRIN indexes on the append-only time axes
-- (database.md §6: audit_events / outbox_events / doc_updates are the
-- huge append-only tables §7 names; BRIN keeps retention/range scans
-- cheap without another full btree). Nullable column + check only;
-- the previous app version writes neither and reads both fine.
ALTER TABLE "file_versions" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_name_nonempty" CHECK ("file_versions"."name" is null or length(btrim("file_versions"."name")) > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "file_versions" VALIDATE CONSTRAINT "file_versions_name_nonempty";--> statement-breakpoint
CREATE INDEX "audit_events_created_brin_idx" ON "audit_events" USING brin ("created_at");--> statement-breakpoint
CREATE INDEX "outbox_events_created_brin_idx" ON "outbox_events" USING brin ("created_at");--> statement-breakpoint
CREATE INDEX "doc_updates_created_brin_idx" ON "doc_updates" USING brin ("created_at");
