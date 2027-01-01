# Serial PK → UUIDv7 migration (issue #305) <!-- req:uuidv7-serial-migration-0001 -->

Preserved contract detail (former plan: uuidv7-serial-migration.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:uuidv7-serial-migration-0002 -->

State: legacy serial PKs tracked by `bun .dev/scripts/db-audit.ts` <!-- req:uuidv7-serial-migration-0003 -->
(allowlist shrinks only); current counts live in PLAN. New tables use
`uuidv7PrimaryKey()` (`packages/client/src/db/uuidv7.ts`).

## Mechanism (expand–contract, per table) <!-- req:uuidv7-serial-migration-0004 -->

1. **Expand — complete for all 33 legacy tables.** <!-- req:uuidv7-serial-migration-0005 -->
   `uuidv7ExpandSql(table)` (`packages/client/src/db/uuidv7-expand-sql.ts`)
   generates per-table SQL: nullable `uuid_id`, backfill with UUIDv7
   timestamped from `created_at` (`music_history`: `played_at`, it has
   no `created_at`), unique index. Idempotent; serial `id` stays PK;
   schema carries `uuidv7ExpandColumn()` so new rows mint `uuid_id`
   app-side (dual-write). `video_bookmarks` expanded in migration
   `0014`, `chat_messages` in `0022`, `diagrams` in `0023`; migration
   `0040_serial_pk_uuidv7_expand` expands the remaining 30 and re-runs
   the idempotent backfill over all 33. The registry is
   `UUIDV7_EXPAND_TABLES`, pinned equal to the db-audit ratchet by
   `.dev/tests/unit/db-uuidv7.test.ts`.
2. **Dual-write guarantee** — all 33 tables carry the <!-- req:uuidv7-serial-migration-0006 -->
   `dockflow_private.mint_uuid_id()` BEFORE INSERT trigger (migration
   `0036`, and `bun run db:push` post-push convergence via
   `uuidv7ExpandConvergenceSql()`): a writer that leaves `uuid_id`
   null (raw SQL, seed, previous app version) gets a UUIDv7 minted at
   insert; an explicit `uuid_id` is preserved. No writer can produce
   a fresh null, so contract readiness converges.
3. **Verify** — on the serving host after `0036` lands: <!-- req:uuidv7-serial-migration-0007 -->
   `SELECT count(*) FROM <table> WHERE uuid_id IS NULL` = 0 for all 33
   (the backfill + trigger make this mechanical; the check is the
   evidence), APIs dual-read where ids are exposed.
4. **Contract** — separate reviewed migration(s), only after step 3 <!-- req:uuidv7-serial-migration-0008 -->
   is verified on the host: `uuid_id` NOT NULL, inbound FK columns
   repoint to it (children gain uuid FK columns first where they only
   carry the integer FK today), PK swap, serial column + sequence
   drop, API id types flip number → string, table removed from
   `LEGACY_SERIAL_TABLES` in the same change. Contract never rides an
   expand migration, and does not land before the host dual-write
   verification — that gate is the remainder of this row.

## Contract order <!-- req:uuidv7-serial-migration-0009 -->

Leaf tables first (no inbound FK), then parents after their <!-- req:uuidv7-serial-migration-0010 -->
children's FK columns have uuid counterparts:

- **Leaves:** blender_scenes, browser_bookmarks, browser_downloads, <!-- req:uuidv7-serial-migration-0011 -->
  browser_history, cad_designs, chat_messages, clipboard_items,
  db_connections, diagrams, document_states, illustrator_documents,
  music_acquisitions, music_blocks, music_follows, music_history,
  music_podcast_bookmarks, music_reports, music_share_likes,
  music_stations, pdf_annotations, presentations, sheet_workbooks,
  video_bookmarks.
- **Parents (inbound FK to repoint at contract):** conversations <!-- req:uuidv7-serial-migration-0012 -->
  (chat_messages), music_playlists + music_tracks
  (music_playlist_items), music_podcasts (music_podcast_episodes),
  music_podcast_episodes (music_podcast_bookmarks), music_shares
  (music_share_comments, music_share_likes, music_reports),
  music_share_comments (music_reports), ssh_hosts
  (user_active_host), video_playlists + video_library_items
  (video_playlist_items).

Each table is one expand slice + one contract slice. The db-audit <!-- req:uuidv7-serial-migration-0013 -->
ratchet count in PLAN updates as contracts land; it stays 33 until
the first contract removes a table.
