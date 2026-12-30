import type { AgentTx } from './agent-seq';
import { allocateAgentSeqs } from './allocate-agent-seqs';

/** Allocate the next single seq; the return is always a real seq. */
export async function allocateAgentSeq(tx: AgentTx, conversationId: number): Promise<number> {
  const [seq] = await allocateAgentSeqs(tx, conversationId, 1);
  if (seq === undefined)
    throw new Error(`seq allocation returned nothing for conversation ${conversationId}`);
  return seq;
}
