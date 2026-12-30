-- expand: widen the db_connections owner index to the keyset
-- order (database.md §22) so the (name, id) asc page is an
-- index-ordered scan including the equal-name tie-break. Same
-- index name, wider key; the previous app version reads/writes
-- unaffected. Renumbered 0051 on fix-forward onto dev (dev
-- migrations through 0044); originally 0045.
DROP INDEX "db_connections_user_idx";--> statement-breakpoint
CREATE INDEX "db_connections_user_idx" ON "db_connections" USING btree ("user_id","name","id");
