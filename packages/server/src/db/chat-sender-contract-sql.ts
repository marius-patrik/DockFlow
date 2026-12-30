/**
 * Contract-phase SQL for `chat_messages` identity (database.md §12):
 * the expand-phase `uuid_id` (migration 0022, dual-written app-side
 * since) becomes the UUIDv7 primary key, the serial `id` drops, and
 * `sender_id` lands as the authenticated actor who persisted each
 * message, with the partial `UNIQUE(sender_id, client_id)` that
 * makes client sends idempotent.
 *
 * Backfills run before any tightening, in one transaction (the
 * migrator wraps the migration; `db:push` runs the same statements
 * as pre-push convergence on a database still carrying the expand
 * shape): `sender_id` from the conversation owner (every legacy row
 * was persisted by that owner's client), NULL `uuid_id` rows minted
 * as UUIDv7 timestamped from `created_at` (the 0022 expression), and
 * duplicate `(sender_id, client_id)` pairs — possible only across
 * conversations, where the old unique was conversation-scoped —
 * keep the earliest row's `client_id` and null the rest, preserving
 * every message. NOT NULL rides validated CHECKs added NOT VALID
 * first, so the contract step takes no long table scan under the
 * ACCESS EXCLUSIVE lock (database.md §5, same pattern as 0037).
 *
 * The checked-in migration carries these exact statements; a unit
 * test pins the two together.
 */
export function chatSenderContractSql(): string[] {
  return [
    `ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "sender_id" text`,
    `UPDATE "chat_messages" m SET "sender_id" = c."user_id" FROM "conversations" c WHERE c."id" = m."conversation_id" AND m."sender_id" IS NULL`,
    `UPDATE "chat_messages" SET "uuid_id" = (
  substr(hex, 1, 8) || '-' || substr(hex, 9, 4) || '-7' || substr(hex, 14, 3)
  || '-' || substr('89ab', 1 + floor(random() * 4)::int, 1) || substr(hex, 18, 3)
  || '-' || substr(hex, 21, 12)
)::uuid
FROM (
  SELECT "id",
    lpad(to_hex((extract(epoch from "created_at") * 1000)::bigint), 12, '0')
      || substr(replace(gen_random_uuid()::text, '-', ''), 13, 20) AS hex
  FROM "chat_messages" WHERE "uuid_id" IS NULL
) AS backfill
WHERE "chat_messages"."id" = backfill."id" AND "chat_messages"."uuid_id" IS NULL`,
    `UPDATE "chat_messages" m SET "client_id" = NULL FROM (
  SELECT "id", row_number() OVER (
    PARTITION BY "sender_id", "client_id" ORDER BY "created_at", "id"
  ) AS rn
  FROM "chat_messages" WHERE "client_id" IS NOT NULL
) AS ranked WHERE m."id" = ranked."id" AND ranked.rn > 1`,
    `ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_sender_not_null" CHECK ("chat_messages"."sender_id" IS NOT NULL) NOT VALID`,
    `ALTER TABLE "chat_messages" VALIDATE CONSTRAINT "chat_messages_sender_not_null"`,
    `ALTER TABLE "chat_messages" ALTER COLUMN "sender_id" SET NOT NULL`,
    `ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_sender_not_null"`,
    `ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_uuid_not_null" CHECK ("chat_messages"."uuid_id" IS NOT NULL) NOT VALID`,
    `ALTER TABLE "chat_messages" VALIDATE CONSTRAINT "chat_messages_uuid_not_null"`,
    `ALTER TABLE "chat_messages" ALTER COLUMN "uuid_id" SET NOT NULL`,
    `ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_uuid_not_null"`,
    `DROP INDEX IF EXISTS "chat_messages_conversation_client_idx"`,
    `DROP INDEX IF EXISTS "chat_messages_uuid_id_idx"`,
    `ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_pkey"`,
    `ALTER TABLE "chat_messages" DROP COLUMN "id"`,
    `ALTER TABLE "chat_messages" RENAME COLUMN "uuid_id" TO "id"`,
    `ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")`,
    `ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "user"("id") ON DELETE cascade ON UPDATE no action`,
    `CREATE UNIQUE INDEX "chat_messages_sender_client_idx" ON "chat_messages" ("sender_id", "client_id") WHERE "chat_messages"."client_id" is not null`,
    `CREATE INDEX "chat_messages_sender_idx" ON "chat_messages" ("sender_id", "conversation_id")`,
  ];
}
