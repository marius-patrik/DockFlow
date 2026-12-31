import {
  AGENT_DRAFT_MAX_CHARS,
  AGENT_DRAFT_MAX_ENTRIES,
  type AgentDraftMap,
} from './agent-draft-types';

/**
 * Junk-tolerant parse of the stored draft map: anything that is not
 * an object of `{ text: string, updatedAt: number }` entries is
 * dropped, empty/whitespace drafts are dropped, text is capped and
 * only the most recent entries survive. Stored data is untrusted
 * (older builds, hand edits, quota-truncated writes).
 */
export function parseAgentDrafts(raw: unknown): AgentDraftMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const entries: [string, { text: string; updatedAt: number }][] = [];
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || typeof value !== 'object' || value === null) continue;
    const { text, updatedAt } = value as { text?: unknown | undefined; updatedAt?: unknown };
    if (typeof text !== 'string' || text.trim() === '') continue;
    entries.push([
      id,
      {
        text: text.slice(0, AGENT_DRAFT_MAX_CHARS),
        updatedAt:
          typeof updatedAt === 'number' && Number.isFinite(updatedAt) && updatedAt > 0
            ? updatedAt
            : 0,
      },
    ]);
  }
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(entries.slice(0, AGENT_DRAFT_MAX_ENTRIES));
}
