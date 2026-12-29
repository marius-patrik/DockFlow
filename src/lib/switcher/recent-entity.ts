/**
 * A closed entity the MRU switcher can reopen (UX §2 recently used +
 * favourites in one switcher): a database table or a browser site.
 * Files and conversations already have recent records (the store's
 * recentFiles, the agent mirror); tables and sites record here when
 * they are requested/opened, so the switcher lists every kind from
 * one place. Local only, like switcher favourites.
 */
export interface RecentEntity {
  kind: 'table' | 'site';
  /** Stable identity: `schema.table` for tables, the URL for sites. */
  id: string;
  label: string;
  /** Epoch ms of last use; newest first in the switcher. */
  at: number;
}

export const RECENT_ENTITIES_KEY = 'dockflow.recentEntities.v1';
export const RECENT_ENTITIES_CAP = 30;
