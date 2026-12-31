-- idempotent: DROP IF EXISTS + CREATE IF NOT EXISTS, so applying
-- on a push-converged host (index already present) converges.
-- expand: widen the db_connections owner index to the keyset
-- order (database.md §22) so the (name, id) asc page is an
-- index-ordered scan including the equal-name tie-break. Same
-- index name, wider key; the previous app version reads/writes
-- unaffected. Renumbered 0057 on fix-forward onto dev (dev
-- migrations through 0052); originally 0045.
DROP INDEX IF EXISTS "db_connections_user_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "db_connections_user_idx" ON "db_connections" USING btree ("user_id","name","id");
