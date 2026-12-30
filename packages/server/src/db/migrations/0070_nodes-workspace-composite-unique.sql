-- dockflow:non-transactional
-- Shard-readiness (database.md §19, PLAN row 33): composite
-- (workspace_id, id) parent key on nodes, the identity table every
-- tenant child composite-FKs on at the flip. Built CONCURRENTLY so
-- the live nodes table never takes a write-blocking lock
-- (database.md §5); idempotent so an interrupted run re-applies.
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "nodes_workspace_id_id_idx" ON app."nodes" USING btree ("workspace_id","id");
