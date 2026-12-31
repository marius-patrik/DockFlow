/**
 * Document References Source Manager (Word parity §7 Citations &
 * Bibliography): the master list (shared, across documents) versus the
 * current list (this document's sources), with copy between lists,
 * edit, delete, search and sort. Pure functions over `SourceRecord`
 * from `references.ts`; the Source Manager dialog and persistence of
 * the master list remain separate checklist work.
 *
 * Word semantics modelled here:
 * - Copying a source whose tag already exists in the destination asks
 *   whether to overwrite; here that is an explicit `onConflict` policy
 *   (`refuse` by default, so nothing is silently overwritten).
 * - A current-list source that is cited in the document cannot be
 *   deleted until its citations are removed (`citedIds` guard, with an
 *   explicit `force` escape).
 * - Editing may rename the tag (id), but never onto an existing tag in
 *   the same list.
 */
import { normalizeSource, parseAuthor, type SourceRecord } from './references';

export type SourceListKind = 'master' | 'current';
export type SourceConflictPolicy = 'refuse' | 'replace' | 'keep' | 'rename';
export type SourceSortKey = 'author' | 'title' | 'year' | 'type' | 'tag';

export interface SourceManagerState {
  master: SourceRecord[];
  current: SourceRecord[];
}

export interface SourceManagerIssue {
  code: string;
  message: string;
  list?: SourceListKind;
  id?: string;
}

export interface SourceManagerResult {
  state: SourceManagerState;
  issues: SourceManagerIssue[];
  /** Ids actually added/replaced/removed/edited by the operation. */
  changed: string[];
}

export const MAX_SOURCES_PER_LIST = 2000;

const issue = (
  code: string,
  message: string,
  list?: SourceListKind,
  id?: string,
): SourceManagerIssue => ({ code, message, ...(list ? { list } : {}), ...(id ? { id } : {}) });

/** Diacritic- and case-insensitive folding for search and sort. */
export function foldSourceText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function normalizeList(
  raw: unknown,
  list: SourceListKind,
  issues: SourceManagerIssue[],
): SourceRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SourceRecord[] = [];
  for (const entry of raw.slice(0, MAX_SOURCES_PER_LIST)) {
    const source = normalizeSource(entry);
    if (seen.has(source.id)) {
      issues.push(
        issue('duplicate-tag', `Duplicate source tag "${source.id}" dropped`, list, source.id),
      );
      continue;
    }
    seen.add(source.id);
    out.push(source);
  }
  if (raw.length > MAX_SOURCES_PER_LIST) {
    issues.push(
      issue('list-truncated', `${list} list truncated to ${MAX_SOURCES_PER_LIST} sources`, list),
    );
  }
  return out;
}

/** Coerce untrusted input into a state; duplicate tags are named, first wins. */
export function normalizeSourceManager(raw: unknown): {
  state: SourceManagerState;
  issues: SourceManagerIssue[];
} {
  const r = (raw ?? {}) as Record<string, unknown>;
  const issues: SourceManagerIssue[] = [];
  return {
    state: {
      master: normalizeList(r.master, 'master', issues),
      current: normalizeList(r.current, 'current', issues),
    },
    issues,
  };
}

const sameSource = (a: SourceRecord, b: SourceRecord): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** Fresh tag derived from `id` that is unused in `taken` (`id-2`, `id-3`, …). */
function renamedTag(id: string, taken: ReadonlySet<string>): string {
  for (let n = 2; ; n += 1) {
    const candidate = `${id}-${n}`.slice(0, 100);
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * Copy sources between lists (master → current or current → master).
 * Unknown ids are named and skipped; identical copies are no-ops;
 * differing copies follow `onConflict` (`refuse` names the conflict and
 * leaves the destination untouched, `replace` overwrites, `keep` skips,
 * `rename` copies under a fresh tag).
 */
export function copySources(
  state: SourceManagerState,
  direction: 'master-to-current' | 'current-to-master',
  ids: readonly string[],
  onConflict: SourceConflictPolicy = 'refuse',
): SourceManagerResult {
  const from: SourceListKind = direction === 'master-to-current' ? 'master' : 'current';
  const to: SourceListKind = from === 'master' ? 'current' : 'master';
  const issues: SourceManagerIssue[] = [];
  const changed: string[] = [];
  const destination = [...state[to]];
  const byId = new Map(destination.map((s, i) => [s.id, i]));
  for (const id of [...new Set(ids)]) {
    const source = state[from].find((s) => s.id === id);
    if (!source) {
      issues.push(issue('unknown-source', `No source "${id}" in the ${from} list`, from, id));
      continue;
    }
    const existingIndex = byId.get(id);
    if (existingIndex === undefined) {
      byId.set(id, destination.length);
      destination.push({ ...source, authors: [...source.authors] });
      changed.push(id);
      continue;
    }
    const existing = destination[existingIndex] as SourceRecord;
    if (sameSource(existing, source)) continue;
    if (onConflict === 'replace') {
      destination[existingIndex] = { ...source, authors: [...source.authors] };
      changed.push(id);
    } else if (onConflict === 'rename') {
      const tag = renamedTag(id, new Set(byId.keys()));
      byId.set(tag, destination.length);
      destination.push({ ...source, id: tag, authors: [...source.authors] });
      changed.push(tag);
    } else if (onConflict === 'keep') {
      issues.push(issue('kept-existing', `Kept existing "${id}" in the ${to} list`, to, id));
    } else {
      issues.push(
        issue(
          'copy-conflict',
          `"${id}" already exists in the ${to} list with different details; not overwritten`,
          to,
          id,
        ),
      );
    }
  }
  return { state: { ...state, [to]: destination }, issues, changed };
}

/**
 * Edit one source in one list. The patch is merged then re-normalised;
 * renaming the tag onto an existing tag in the same list is refused.
 * The other list is never touched (Word edits each list separately).
 */
export function editSource(
  state: SourceManagerState,
  list: SourceListKind,
  id: string,
  patch: Record<string, unknown>,
): SourceManagerResult {
  const index = state[list].findIndex((s) => s.id === id);
  if (index < 0) {
    return {
      state,
      issues: [issue('unknown-source', `No source "${id}" in the ${list} list`, list, id)],
      changed: [],
    };
  }
  const edited = normalizeSource({ ...state[list][index], ...patch });
  if (edited.id !== id && state[list].some((s) => s.id === edited.id)) {
    return {
      state,
      issues: [
        issue(
          'tag-taken',
          `Tag "${edited.id}" is already used in the ${list} list`,
          list,
          edited.id,
        ),
      ],
      changed: [],
    };
  }
  const next = [...state[list]];
  next[index] = edited;
  return { state: { ...state, [list]: next }, issues: [], changed: [edited.id] };
}

/**
 * Delete sources from one list. Current-list sources cited in the
 * document (`citedIds`) are refused unless `force` is set, matching
 * Word's refusal to delete a cited source.
 */
export function deleteSources(
  state: SourceManagerState,
  list: SourceListKind,
  ids: readonly string[],
  options: { citedIds?: readonly string[]; force?: boolean } = {},
): SourceManagerResult {
  const issues: SourceManagerIssue[] = [];
  const changed: string[] = [];
  const cited = new Set(options.citedIds ?? []);
  const remove = new Set<string>();
  for (const id of [...new Set(ids)]) {
    if (!state[list].some((s) => s.id === id)) {
      issues.push(issue('unknown-source', `No source "${id}" in the ${list} list`, list, id));
    } else if (list === 'current' && cited.has(id) && !options.force) {
      issues.push(
        issue('source-cited', `"${id}" is cited in the document and cannot be deleted`, list, id),
      );
    } else {
      remove.add(id);
      changed.push(id);
    }
  }
  return {
    state: { ...state, [list]: state[list].filter((s) => !remove.has(s.id)) },
    issues,
    changed,
  };
}

const searchable = (source: SourceRecord): string =>
  foldSourceText(
    [
      source.id,
      source.type,
      ...source.authors,
      source.title,
      source.year,
      source.publisher,
      source.city,
      source.journal,
      source.url,
    ].join(' '),
  );

/**
 * Search one list: every whitespace-separated token must match
 * (diacritic/case-insensitive substring over tag, type, authors, title,
 * year, publisher, city, journal and URL). An empty query matches all.
 */
export function searchSources(sources: readonly SourceRecord[], query: string): SourceRecord[] {
  const tokens = foldSourceText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...sources];
  return sources.filter((source) => {
    const haystack = searchable(source);
    return tokens.every((token) => haystack.includes(token));
  });
}

const sortValue = (source: SourceRecord, key: SourceSortKey): string => {
  switch (key) {
    case 'author':
      return foldSourceText(
        source.authors.length > 0
          ? `${parseAuthor(source.authors[0] as string).surname} ${source.authors.join(' ')}`
          : source.title,
      );
    case 'title':
      return foldSourceText(source.title);
    case 'year':
      // Undated sources sort last ascending (Word shows them as n.d.).
      return source.year ? source.year.padStart(10, '0') : '￿';
    case 'type':
      return source.type;
    case 'tag':
      return foldSourceText(source.id);
  }
};

/** Stable sort by key; ties fall back to author, then title, then tag. */
export function sortSources(
  sources: readonly SourceRecord[],
  key: SourceSortKey = 'author',
  direction: 'asc' | 'desc' = 'asc',
): SourceRecord[] {
  const sign = direction === 'desc' ? -1 : 1;
  return sources
    .map((source, index) => ({ source, index }))
    .sort((a, b) => {
      for (const k of [key, 'author', 'title', 'tag'] as SourceSortKey[]) {
        const cmp = sortValue(a.source, k).localeCompare(sortValue(b.source, k));
        if (cmp !== 0) return sign * cmp;
      }
      return a.index - b.index;
    })
    .map(({ source }) => source);
}

export interface SourceManagerSummary {
  masterCount: number;
  currentCount: number;
  /** Tags present only in the master / only in the current list. */
  masterOnly: string[];
  currentOnly: string[];
  /** Tags in both lists with identical / differing details. */
  shared: string[];
  diverged: string[];
  /** Placeholder sources per list (Word shows these as incomplete). */
  masterPlaceholders: string[];
  currentPlaceholders: string[];
}

/** Master-vs-current comparison for the dialog header and sync prompts. */
export function sourceManagerSummary(state: SourceManagerState): SourceManagerSummary {
  const masterById = new Map(state.master.map((s) => [s.id, s]));
  const currentById = new Map(state.current.map((s) => [s.id, s]));
  const shared: string[] = [];
  const diverged: string[] = [];
  for (const [id, source] of currentById) {
    const master = masterById.get(id);
    if (!master) continue;
    (sameSource(master, source) ? shared : diverged).push(id);
  }
  return {
    masterCount: state.master.length,
    currentCount: state.current.length,
    masterOnly: state.master.filter((s) => !currentById.has(s.id)).map((s) => s.id),
    currentOnly: state.current.filter((s) => !masterById.has(s.id)).map((s) => s.id),
    shared,
    diverged,
    masterPlaceholders: state.master.filter((s) => s.placeholder).map((s) => s.id),
    currentPlaceholders: state.current.filter((s) => s.placeholder).map((s) => s.id),
  };
}
