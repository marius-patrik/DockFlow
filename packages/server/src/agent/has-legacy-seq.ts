import { and, eq, isNull } from 'drizzle-orm';
import { agentMessages } from '../db/schema';
import type { Db } from './agent-seq';

/** True when pre-slice NULL-seq rows still need the backfill. */
export async function hasLegacySeq(db: Db, conversationId: number): Promise<boolean> {
  const [legacy] = await db
    .select({ id: agentMessages.id })
    .from(agentMessages)
    .where(and(eq(agentMessages.conversationId, conversationId), isNull(agentMessages.seq)))
    .limit(1);
  return legacy !== undefined;
}
