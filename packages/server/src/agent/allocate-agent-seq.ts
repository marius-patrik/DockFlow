import { allocateAgentSeqs } from './allocate-agent-seqs';
import type { AgentTx } from './agent-seq';

/** Allocate the next single seq; see allocateAgentSeqs. */
export async function allocateAgentSeq(tx: AgentTx, conversationId: number): Promise<number> {
  const [seq] = await allocateAgentSeqs(tx, conversationId, 1);
  return seq ?? 1;
}
