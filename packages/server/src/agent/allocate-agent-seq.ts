import type { AgentTx } from './agent-seq';
import { allocateAgentSeqs } from './allocate-agent-seqs';

/** Allocate the next single seq. See allocateAgentSeqs. */
export async function allocateAgentSeq(tx: AgentTx, conversationId: number): Promise<number> {
  const [seq] = await allocateAgentSeqs(tx, conversationId, 1);
  return seq ?? 1;
}
