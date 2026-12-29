import { orderSwitcherCandidates } from './order-switcher-candidates';
import type { RecentEntity } from './recent-entity';

/** One row of the MRU switcher (UX §2: recently used + favourites
 * across panels — files, chats, diagrams, tables, sites — in one
 * switcher). `key` is the favourite identity: a panel id for panels
 * (the legacy favourites shape), `kind:id` for closed entities. */
export interface SwitcherEntry {
  key: string;
  kind: 'panel' | 'file' | 'conversation' | 'table' | 'site';
  /** Panel id, file path, conversation id, `schema.table`, or URL. */
  id: string;
  /** Display label for closed entities; panels resolve via panelTitle. */
  label: string;
  /** Secondary text: file folder, table schema, site host. */
  detail: string;
  /** True while the entity is an open panel (activate, don't reopen). */
  open: boolean;
}

export interface SwitcherEntryInput {
  openIds: readonly string[];
  mru: readonly string[];
  activeId: string | null;
  favourites: readonly string[];
  /** Store recentFiles, newest first (diagrams are files too). */
  recentFiles: readonly string[];
  /** Recent agent conversations, newest first. */
  conversations: readonly { id: number; title: string }[];
  /** Recorded table/site recents, newest first. */
  recentEntities: readonly RecentEntity[];
  /** Registered panel ids, so a closed favourite panel can reopen. */
  panelIds: readonly string[];
}

const CLOSED_LIMIT = 8;

function fileEntry(path: string): SwitcherEntry {
  const parts = path.split('/').filter(Boolean);
  return {
    key: `file:${path}`,
    kind: 'file',
    id: path,
    label: parts.at(-1) ?? path,
    detail: parts.length > 1 ? parts.slice(0, -1).join('/') : '',
    open: false,
  };
}

function closedEntries(input: SwitcherEntryInput): SwitcherEntry[] {
  const openFiles = new Set(
    input.openIds.filter((id) => id.startsWith('editor:')).map((id) => id.slice('editor:'.length)),
  );
  const files = input.recentFiles
    .filter((path) => !openFiles.has(path))
    .slice(0, CLOSED_LIMIT)
    .map(fileEntry);
  const conversations = input.conversations.slice(0, CLOSED_LIMIT).map(
    (conversation): SwitcherEntry => ({
      key: `conversation:${conversation.id}`,
      kind: 'conversation',
      id: String(conversation.id),
      label: conversation.title.trim(),
      detail: '',
      open: false,
    }),
  );
  const entities = input.recentEntities.slice(0, CLOSED_LIMIT).map(
    (entity): SwitcherEntry => ({
      key: `${entity.kind}:${entity.id}`,
      kind: entity.kind,
      id: entity.id,
      label: entity.label,
      detail: entity.kind === 'table' ? (entity.id.split('.')[0] ?? '') : entity.id,
      open: false,
    }),
  );
  return [...files, ...conversations, ...entities];
}

/**
 * Switcher rows: favourites first (open or closed — a favourite panel
 * that is closed reopens, a favourite file/chat/table/site reopens
 * from its recent record), then open panels in MRU order, then closed
 * recents. The active panel never lists; every key appears once.
 */
export function buildSwitcherEntries(input: SwitcherEntryInput): SwitcherEntry[] {
  const openRanked = orderSwitcherCandidates(
    input.openIds,
    input.mru,
    input.activeId,
    input.favourites,
  );
  const openEntries = openRanked.map(
    (id): SwitcherEntry => ({
      key: id,
      kind: 'panel',
      id,
      label: '',
      detail: '',
      open: true,
    }),
  );
  const closed = closedEntries(input);
  const closedByKey = new Map(closed.map((entry) => [entry.key, entry]));
  const favouriteEntries: SwitcherEntry[] = [];
  for (const key of input.favourites) {
    if (key === input.activeId) continue;
    const open = openEntries.find((entry) => entry.key === key);
    if (open) {
      favouriteEntries.push(open);
      continue;
    }
    const recent = closedByKey.get(key);
    if (recent) {
      favouriteEntries.push(recent);
      continue;
    }
    // A favourite panel that is closed and has no recent record still
    // reopens by id; a favourite file reopens by path.
    if (input.panelIds.includes(key)) {
      favouriteEntries.push({ key, kind: 'panel', id: key, label: '', detail: '', open: false });
    } else if (key.startsWith('file:')) {
      favouriteEntries.push(fileEntry(key.slice('file:'.length)));
    }
  }
  const seen = new Set(favouriteEntries.map((entry) => entry.key));
  const rest = [...openEntries, ...closed].filter((entry) => !seen.has(entry.key));
  return [...favouriteEntries, ...rest];
}
