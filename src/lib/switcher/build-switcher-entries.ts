import { type RecentEntity, recentEntityKey } from './recent-entity-key';

export type SwitcherEntry =
  { type: 'panel'; id: string } | { type: 'recent'; id: string; entity: RecentEntity };

export interface SwitcherEntriesInput {
  /** Open panels, already MRU/favourite ordered, active excluded. */
  openCandidates: readonly string[];
  /** Recorded closed entities, most recent first. */
  recents: readonly RecentEntity[];
  /** Recently opened file paths, most recent first. */
  recentFiles: readonly string[];
  /** File paths currently open as editor/document tabs. */
  openFiles: readonly string[];
  favourites: readonly string[];
  /** Configured cap for the closed-recents section. */
  recentLimit: number;
}

/**
 * One switcher list (UX §2): open panels first in their MRU order,
 * then closed entities — files, chats, diagrams, tables, sites —
 * most recent first with favourite recents pinned to the top of the
 * recents section. Files already open drop out (they are in the open
 * section); a recorded file entity wins over the plain recent-files
 * entry for the same path.
 */
export function buildSwitcherEntries(input: SwitcherEntriesInput): SwitcherEntry[] {
  const open: SwitcherEntry[] = input.openCandidates.map((id) => ({ type: 'panel', id }));
  if (input.recentLimit <= 0) return open;
  const openFiles = new Set(input.openFiles);
  const seen = new Set<string>();
  const closed: RecentEntity[] = [];
  const consider = (entity: RecentEntity) => {
    const key = recentEntityKey(entity);
    if (seen.has(key)) return;
    if (entity.kind === 'file' && openFiles.has(entity.id)) return;
    seen.add(key);
    closed.push(entity);
  };
  for (const entity of input.recents) consider(entity);
  for (const path of input.recentFiles) {
    consider({
      kind: 'file',
      id: path,
      label: path.split('/').pop() ?? path,
      detail: path,
      at: 0,
    });
  }
  const favouriteSet = new Set(input.favourites);
  const pinned = closed.filter((entity) => favouriteSet.has(recentEntityKey(entity)));
  const rest = closed.filter((entity) => !favouriteSet.has(recentEntityKey(entity)));
  const recents: SwitcherEntry[] = [...pinned, ...rest]
    .slice(0, input.recentLimit)
    .map((entity) => ({ type: 'recent', id: recentEntityKey(entity), entity }));
  return [...open, ...recents];
}
