/**
 * Message metadata for one streamed Agent answer (UX §20 Agent
 * panel): model + total token usage on stream finish, plus cost
 * only when the gateway/provider reported one in provider
 * metadata — cost is never estimated from a price table. The
 * client persists this as a `data-usage` part so model/token/cost
 * visibility survives reload.
 */
export interface AgentMessageMetadata {
  model: string;
  usage: {
    inputTokens?: number | undefined;
    outputTokens?: number | undefined;
    totalTokens?: number | undefined;
  };
  cost?: number | undefined;
  currency?: string | undefined;
}

function findCost(value: unknown, depth: number): { cost: number; currency?: string } | null {
  if (depth > 4 || typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  for (const key of ['cost', 'costUsd', 'cost_usd', 'totalCost', 'total_cost']) {
    const cost = record[key];
    if (typeof cost === 'number' && Number.isFinite(cost) && cost >= 0) {
      const currency =
        typeof record.currency === 'string' && /^[A-Z]{3}$/.test(record.currency)
          ? record.currency
          : undefined;
      return { cost, ...(currency ? { currency } : {}) };
    }
  }
  for (const entry of Object.values(record)) {
    const found = findCost(entry, depth + 1);
    if (found) return found;
  }
  return null;
}

export function agentMessageMetadata(input: {
  model: string;
  totalUsage: {
    inputTokens?: number | undefined;
    outputTokens?: number | undefined;
    totalTokens?: number | undefined;
  };
  providerMetadata?: unknown;
}): AgentMessageMetadata {
  const { inputTokens, outputTokens, totalTokens } = input.totalUsage;
  const reported = findCost(input.providerMetadata, 0);
  return {
    model: input.model,
    usage: {
      ...(typeof inputTokens === 'number' ? { inputTokens } : {}),
      ...(typeof outputTokens === 'number' ? { outputTokens } : {}),
      ...(typeof totalTokens === 'number'
        ? { totalTokens }
        : typeof inputTokens === 'number' && typeof outputTokens === 'number'
          ? { totalTokens: inputTokens + outputTokens }
          : {}),
    },
    ...(reported ? { cost: reported.cost } : {}),
    ...(reported?.currency ? { currency: reported.currency } : {}),
  };
}
