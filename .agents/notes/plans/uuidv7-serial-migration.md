# Serial PK → UUIDv7 migration (PLAN row 38, issue #305)

State: legacy serial PKs tracked by `bun .dev/scripts/db-audit.ts`
(allowlist shrinks only); current counts live in PLAN row 38. New tables use `uuidv7PrimaryKey()`
(`packages/client/src/db/uuidv7.ts`).

## Mechanism (expand–contract, per table)

1. **Expand** — `uuidv7ExpandSql(table)` (`packages/client/src/db/uuidv7-expand-sql.ts`)
   generates the migration: nullable `uuid_id`, backfill with UUIDv7
   timestamped from `created_at`, unique index. Idempotent; serial
   `id` stays PK; schema adds `uuidv7ExpandColumn()` so new rows mint
   `uuid_id` app-side (dual-write). Done for `video_bookmarks`
   (migration `0014_video_bookmarks_uuidv7_expand`).
2. **Verify** — production rows all carry `uuid_id`
   (`SELECT count(*) FROM <table> WHERE uuid_id IS NULL` = 0), APIs
   dual-read where ids are exposed.
3. **Contract** — separate reviewed migration: `uuid_id` NOT NULL,
   inbound FK columns repoint to it, PK swap, serial column +
   sequence drop, table removed from `LEGACY_SERIAL_TABLES` in the
   same change. Contract never rides the expand migration.

Tables without `created_at` pass their timestamp column to
`uuidv7ExpandSql(table, column)`; tables with no timestamp backfill
from migration time and note it in the migration header.

## Order

Leaf tables first (no inbound FK), then parents after their
children's FK columns have uuid counterparts:

- **Leaves (expand any time):** blender_scenes, browser_bookmarks,
  browser_downloads, browser_history, cad_designs, chat_messages (expand done,
  migration 0022), clipboard_items, db_connections, diagrams (expand done,
  migration 0023), document_states,
  illustrator_documents, music_acquisitions, music_blocks,
  music_follows, music_history, music_podcast_bookmarks,
  music_reports, music_share_likes, music_stations, pdf_annotations,
  presentations, sheet_workbooks, video_bookmarks (expand done).
- **Parents (inbound FK to repoint at contract):** conversations
  (chat_messages), music_playlists + music_tracks
  (music_playlist_items), music_podcasts (music_podcast_episodes),
  music_podcast_episodes (music_podcast_bookmarks), music_shares
  (music_share_comments, music_share_likes, music_reports),
  music_share_comments (music_reports), ssh_hosts
  (user_active_host), video_playlists + video_library_items
  (video_playlist_items).

Each table is one expand slice + one contract slice; the db-audit
ratchet count in PLAN row 67 updates as contracts land.
