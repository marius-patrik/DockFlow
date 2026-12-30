-- contract: unique live sibling names on nodes (database.md §1/§11).
-- The previous app version let document writers insert duplicate
-- live sibling names (kind panels allow duplicate source names);
-- this change ships the allocator with the index (writers allocate
-- the first free suffixed name under a per-owner advisory lock,
-- packages/server/src/node-sibling-name.ts), and the serving host
-- applies migration + code together, so no running version writes
-- against the unique index without allocating.
-- Dedupe first (verbatim from
-- packages/server/src/db/node-sibling-dedupe-sql.ts, which db:push
-- runs before creating the same index): oldest live row in each
-- (owner, parent, lower(name)) group keeps the name, later rows
-- take the first free suffix; trashed rows are untouched.
DO $$
DECLARE
  dup record;
  base text;
  candidate text;
  suffix integer;
BEGIN
  FOR dup IN
    SELECT id, owner_id, parent_id, name,
      row_number() OVER (
        PARTITION BY owner_id, parent_id, lower(name)
        ORDER BY created_at, id
      ) AS rn
    FROM "nodes"
    WHERE deleted_at IS NULL
  LOOP
    IF dup.rn > 1 THEN
      base := CASE WHEN trim(dup.name) = '' THEN 'Untitled' ELSE dup.name END;
      suffix := dup.rn;
      LOOP
        candidate := base || ' (' || suffix || ')';
        EXIT WHEN NOT EXISTS (
          SELECT 1 FROM "nodes"
          WHERE owner_id = dup.owner_id
            AND parent_id IS NOT DISTINCT FROM dup.parent_id
            AND deleted_at IS NULL
            AND lower(name) = lower(candidate)
            AND id <> dup.id
        );
        suffix := suffix + 1;
      END LOOP;
      UPDATE "nodes"
      SET name = candidate, version = version + 1, updated_at = now()
      WHERE id = dup.id;
    END IF;
  END LOOP;
END $$;--> statement-breakpoint
DROP INDEX IF EXISTS "nodes_live_parent_lower_name_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "nodes_live_parent_lower_name_idx" ON "nodes" USING btree ("owner_id", coalesce("parent_id", '00000000-0000-0000-0000-000000000000'::uuid), lower("name")) WHERE "nodes"."deleted_at" is null;
