-- contract: chat_messages.seq NOT NULL (database.md §1). Every insert
-- site has allocated seq from the conversations.last_seq counter since
-- DB slice 4, so the previous app version already writes it on every
-- row; legacy NULL rows (predating the column) are backfilled gapless
-- in id order below, continuing past both the counter and the highest
-- existing seq, and counted as read — the same semantics as the
-- runtime backfill in packages/server/src/agent/agent-seq.ts.
-- SET NOT NULL rides a validated CHECK (seq IS NOT NULL) added
-- NOT VALID first, so the contract step takes no long table scan
-- under the ACCESS EXCLUSIVE lock (database.md §5).
WITH legacy AS (
  SELECT
    m.id,
    m.conversation_id,
    row_number() OVER (PARTITION BY m.conversation_id ORDER BY m.id) AS rn,
    greatest(
      c.last_seq,
      coalesce(
        (SELECT max(x.seq) FROM "chat_messages" x WHERE x.conversation_id = m.conversation_id),
        0
      )
    ) AS base
  FROM "chat_messages" m
  JOIN "conversations" c ON c.id = m.conversation_id
  WHERE m.seq IS NULL
),
filled AS (
  UPDATE "chat_messages" m
  SET seq = legacy.base + legacy.rn
  FROM legacy
  WHERE m.id = legacy.id
  RETURNING m.conversation_id, m.seq
)
UPDATE "conversations" c
SET
  last_seq = greatest(c.last_seq, filled_max.max_seq),
  last_read_seq = greatest(c.last_read_seq, filled_max.max_seq)
FROM (
  SELECT conversation_id, max(seq) AS max_seq FROM filled GROUP BY conversation_id
) filled_max
WHERE c.id = filled_max.conversation_id;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_seq_not_null" CHECK ("chat_messages"."seq" IS NOT NULL) NOT VALID;--> statement-breakpoint
ALTER TABLE "chat_messages" VALIDATE CONSTRAINT "chat_messages_seq_not_null";--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "seq" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_seq_not_null";--> statement-breakpoint
ALTER TABLE "chat_messages" DROP CONSTRAINT IF EXISTS "chat_messages_seq_positive";--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_seq_positive" CHECK ("chat_messages"."seq" > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "chat_messages" VALIDATE CONSTRAINT "chat_messages_seq_positive";
