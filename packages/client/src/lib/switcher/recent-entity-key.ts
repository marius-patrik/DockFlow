/**
 * One closed entity the MRU switcher can reopen (UX §2 recently used
 * across panels): a file, Agent conversation, diagram, database table
 * or browser site that is not currently open as a panel. `id` is the
 * reopening handle per kind — file path, conversation id, diagram
 * key, `schema.table`, site URL. `label` is what the switcher shows;
 * `detail` is the secondary line (path, URL, schema). `at` is the
 * last-used epoch ms, most recent first in the stored list.
 */
export type RecentEntityKind = 'file' | 'chat' | 'diagram' | 'table' | 'site';

export interface RecentEntity {
  kind: RecentEntityKind;
  id: string;
  label: string;
  detail?: string;
  at: number;
}

/** Stable switcher/favourite key for one recent entity. */
export function recentEntityKey(entity: Pick<RecentEntity, 'kind' | 'id'>): string {
  return `recent:${entity.kind}:${entity.id}`;
}
