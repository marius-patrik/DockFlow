import type { InboxPrefs } from './triage-types';

/** Parse saved notifications-inbox prefs; unknown shapes use defaults. */
export function parseInboxPrefs(raw: string | null): InboxPrefs {
  const fallback: InboxPrefs = { filter: 'unread', groupBy: 'repo' };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<InboxPrefs>;
    return {
      filter:
        parsed.filter === 'all' || parsed.filter === 'participating' || parsed.filter === 'saved'
          ? parsed.filter
          : 'unread',
      groupBy: parsed.groupBy === 'date' || parsed.groupBy === 'none' ? parsed.groupBy : 'repo',
    };
  } catch {
    return fallback;
  }
}
