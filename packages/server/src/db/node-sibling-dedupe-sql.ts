/**
 * Live sibling-name dedupe (database.md §1/§11, migration 0043):
 * rename every live `nodes` row after the first in its
 * (owner, parent, lower(name)) group to the first free
 * `name (n)` suffix — the same allocation the runtime writers use
 * (`node-sibling-name.ts`) — so the partial unique index
 * `nodes_live_parent_lower_name_idx` can be created over existing
 * data. The oldest row (created_at, then id) keeps the name;
 * trashed rows are untouched and may keep duplicate names. Empty
 * names suffix from `Untitled`, matching the allocator.
 *
 * Idempotent: a database with no live duplicates updates nothing.
 * The checked-in migration carries this text verbatim and
 * `db:push` runs it before drizzle-kit creates the unique index,
 * so the migrate and push paths converge identically.
 */
export const NODE_SIBLING_DEDUPE_SQL = `DO $$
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
END $$;`;
