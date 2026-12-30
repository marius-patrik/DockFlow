/**
 * Playlist fractional-order contract (database.md §1, migration
 * 0065): integer `position` (part of the PK, so every insert/move
 * renumbered siblings) becomes text `order_key` midpoint keys
 * (packages/server/src/db/order-key.ts). PK becomes
 * (playlist_id, track_id/item_id); unique (playlist_id, order_key)
 * carries the order. Backfill spreads keys by old position
 * (base36, width 6, step 36^3, never ending in '0').
 *
 * Run by migration 0065 verbatim and by `bun run db:push`
 * pre-push convergence when a database still carries `position`
 * (the serving host's update path): without it drizzle-kit sees a
 * drop+add column pair and prompts for a rename decision
 * non-interactively. Guarded by the caller on the old shape;
 * statements assume `position` exists.
 */
export const PLAYLIST_ORDER_CONTRACT_SQL = `
ALTER TABLE "music_playlist_items" ADD COLUMN IF NOT EXISTS "order_key" text;
ALTER TABLE "video_playlist_items" ADD COLUMN IF NOT EXISTS "order_key" text;
CREATE OR REPLACE FUNCTION public.dockflow_order_key_backfill(pos integer) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  alphabet text := '0123456789abcdefghijklmnopqrstuvwxyz';
  value bigint := (pos::bigint + 1) * 46656;
  result text := '';
BEGIN
  IF value % 36 = 0 THEN value := value + 1; END IF;
  WHILE value > 0 LOOP
    result := substr(alphabet, (value % 36)::int + 1, 1) || result;
    value := value / 36;
  END LOOP;
  RETURN lpad(result, 6, '0');
END;
$$;
UPDATE "music_playlist_items" SET "order_key" = public.dockflow_order_key_backfill("position") WHERE "order_key" IS NULL;
UPDATE "video_playlist_items" SET "order_key" = public.dockflow_order_key_backfill("position") WHERE "order_key" IS NULL;
DROP FUNCTION public.dockflow_order_key_backfill(integer);
ALTER TABLE "music_playlist_items" ALTER COLUMN "order_key" SET NOT NULL;
ALTER TABLE "video_playlist_items" ALTER COLUMN "order_key" SET NOT NULL;
DO $$ DECLARE c text; BEGIN SELECT conname INTO c FROM pg_constraint WHERE conrelid = 'app.music_playlist_items'::regclass AND contype = 'p'; IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE app.music_playlist_items DROP CONSTRAINT %I', c); END IF; END $$;
DO $$ DECLARE c text; BEGIN SELECT conname INTO c FROM pg_constraint WHERE conrelid = 'app.video_playlist_items'::regclass AND contype = 'p'; IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE app.video_playlist_items DROP CONSTRAINT %I', c); END IF; END $$;
ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_pkey" PRIMARY KEY ("playlist_id", "track_id");
ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_pkey" PRIMARY KEY ("playlist_id", "item_id");
CREATE UNIQUE INDEX IF NOT EXISTS "music_playlist_items_playlist_order_key_idx" ON "music_playlist_items" ("playlist_id", "order_key");
CREATE UNIQUE INDEX IF NOT EXISTS "video_playlist_items_playlist_order_key_idx" ON "video_playlist_items" ("playlist_id", "order_key");
ALTER TABLE "music_playlist_items" DROP CONSTRAINT IF EXISTS "music_playlist_items_position_nonneg";
ALTER TABLE "video_playlist_items" DROP CONSTRAINT IF EXISTS "video_playlist_items_position_nonneg";
ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_order_key_shape" CHECK ("order_key" ~ '^[0-9a-z]+$' and right("order_key", 1) <> '0' and length("order_key") <= 64);
ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_order_key_shape" CHECK ("order_key" ~ '^[0-9a-z]+$' and right("order_key", 1) <> '0' and length("order_key") <= 64);
ALTER TABLE "music_playlist_items" DROP COLUMN IF EXISTS "position";
ALTER TABLE "video_playlist_items" DROP COLUMN IF EXISTS "position";
`;
