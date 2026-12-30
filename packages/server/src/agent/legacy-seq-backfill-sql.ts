import { agentMessages } from '@dockflow/client/db/schema';
import { sql } from 'drizzle-orm';

/**
 * Legacy NULL-seq backfill statement. The table reference goes through
 * the Drizzle table object so the SQL always names the real table
 * (`chat_messages`) — a hand-written name drifted once and broke
 * backfill for every pre-seq conversation.
 */
export function legacySeqBackfillSql(conversationId: number) {
  return sql`
    update ${agentMessages} as m
    set seq = c.last_seq + ranked.rn
    from conversations as c,
      (select id, row_number() over (order by id) as rn
       from ${agentMessages}
       where conversation_id = ${conversationId} and seq is null) as ranked
    where m.id = ranked.id and c.id = ${conversationId}
  `;
}
