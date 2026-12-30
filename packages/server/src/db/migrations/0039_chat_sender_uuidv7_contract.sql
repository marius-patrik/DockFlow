-- contract: chat_messages UUIDv7 PK + sender_id (database.md §12).
-- The previous app version reads the serial id and writes without
-- sender_id, so app and migration deploy together (the serving host
-- classifies server/db changes as an API restart, and db:push runs the
-- same statements as pre-push convergence via
-- packages/server/src/db/chat-sender-contract-sql.ts, which this
-- file carries verbatim). Expand phase was migration 0022
-- (uuid_id backfilled from created_at, dual-written app-side since).
-- data-migration: sender_id backfills from conversations.user_id,
-- NULL uuid_id rows mint UUIDv7 from created_at, duplicate
-- (sender_id, client_id) pairs keep the earliest client_id.
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "sender_id" text;
--> statement-breakpoint
UPDATE "chat_messages" m SET "sender_id" = c."user_id" FROM "conversations" c WHERE c."id" = m."conversation_id" AND m."sender_id" IS NULL;
--> statement-breakpoint
UPDATE "chat_messages" SET "uuid_id" = (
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
WHERE "chat_messages"."id" = backfill."id" AND "chat_messages"."uuid_id" IS NULL;
--> statement-breakpoint
UPDATE "chat_messages" m SET "client_id" = NULL FROM (
  SELECT "id", row_number() OVER (
    PARTITION BY "sender_id", "client_id" ORDER BY "created_at", "id"
  ) AS rn
  FROM "chat_messages" WHERE "client_id" IS NOT NULL
) AS ranked WHERE m."id" = ranked."id" AND ranked.rn > 1;
--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_sender_not_null" CHECK ("chat_messages"."sender_id" IS NOT NULL) NOT VALID;
--> statement-breakpoint
ALTER TABLE "chat_messages" VALIDATE CONSTRAINT "chat_messages_sender_not_null";
--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "sender_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_sender_not_null";
--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_uuid_not_null" CHECK ("chat_messages"."uuid_id" IS NOT NULL) NOT VALID;
--> statement-breakpoint
ALTER TABLE "chat_messages" VALIDATE CONSTRAINT "chat_messages_uuid_not_null";
--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "uuid_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_uuid_not_null";
--> statement-breakpoint
DROP INDEX IF EXISTS "chat_messages_conversation_client_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "chat_messages_uuid_id_idx";
--> statement-breakpoint
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_pkey";
--> statement-breakpoint
ALTER TABLE "chat_messages" DROP COLUMN "id";
--> statement-breakpoint
ALTER TABLE "chat_messages" RENAME COLUMN "uuid_id" TO "id";
--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id");
--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "chat_messages_sender_client_idx" ON "chat_messages" ("sender_id", "client_id") WHERE "chat_messages"."client_id" is not null;
--> statement-breakpoint
CREATE INDEX "chat_messages_sender_idx" ON "chat_messages" ("sender_id", "conversation_id");
