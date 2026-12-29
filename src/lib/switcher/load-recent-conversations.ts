/**
 * Recent agent conversations for the MRU switcher (UX §2), read from
 * the agent mirror (`dockflow-agent`, written by the Agent panel)
 * without importing the panel's data layer into the shell. Newest
 * first by `updatedAt`; junk reads as empty.
 */
export function loadRecentConversations(): { id: number; title: string }[] {
  try {
    const raw = localStorage.getItem('dockflow-agent');
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const conversations =
      typeof parsed === 'object' && parsed !== null
        ? (parsed as { conversations?: unknown }).conversations
        : null;
    if (!Array.isArray(conversations)) return [];
    return conversations
      .filter(
        (entry): entry is { id: number; title: string; updatedAt?: string } =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as { id?: unknown }).id === 'number' &&
          typeof (entry as { title?: unknown }).title === 'string',
      )
      .sort((a, b) => Date.parse(b.updatedAt ?? '') - Date.parse(a.updatedAt ?? ''))
      .map((entry) => ({ id: entry.id, title: entry.title }));
  } catch {
    return [];
  }
}
