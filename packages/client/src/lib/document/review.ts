/**
 * Document Review engine (Word parity §9, .agents/notes/requirements/document-review.md):
 * word-count statistics, thesaurus, threaded comments, tracked revisions,
 * document compare/combine, proofing dictionaries and restrict-editing.
 * Pure functions; the panel and server procedures share this module.
 */

const str = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const bool = (v: unknown): boolean => v === true;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/* ---------------- Word count ---------------- */

export interface WordCountStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  lines: number;
  sentences: number;
  pages: number;
  readingMinutes: number;
}

export function wordCountStats(
  paragraphs: string[],
  options: {
    footnoteParagraphs?: string[];
    includeFootnotes?: boolean;
    wordsPerPage?: number;
  } = {},
): WordCountStats {
  const all = options.includeFootnotes
    ? [...paragraphs, ...(options.footnoteParagraphs ?? [])]
    : paragraphs;
  const text = all.join('\n');
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  const sentences = (text.match(/[.!?…]+(?=\s|$)/g) ?? []).length;
  return {
    words,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    paragraphs: all.filter((p) => p.trim().length > 0).length,
    lines: all.reduce((sum, p) => sum + Math.max(1, p.split('\n').length), 0),
    sentences,
    pages: Math.max(words === 0 ? 0 : 1, Math.ceil(words / (options.wordsPerPage ?? 500))),
    readingMinutes: Math.round((words / 200) * 10) / 10,
  };
}

/* ---------------- Thesaurus ---------------- */

const THESAURUS: Record<string, { synonyms: string[]; antonyms: string[] }> = {
  good: { synonyms: ['fine', 'sound', 'solid', 'worthy'], antonyms: ['bad', 'poor'] },
  bad: { synonyms: ['poor', 'weak', 'faulty'], antonyms: ['good', 'fine'] },
  big: { synonyms: ['large', 'huge', 'vast', 'great'], antonyms: ['small', 'tiny'] },
  small: { synonyms: ['little', 'tiny', 'minor'], antonyms: ['big', 'large'] },
  fast: { synonyms: ['quick', 'rapid', 'swift'], antonyms: ['slow'] },
  slow: { synonyms: ['gradual', 'unhurried'], antonyms: ['fast', 'quick'] },
  happy: { synonyms: ['glad', 'pleased', 'joyful'], antonyms: ['sad', 'unhappy'] },
  sad: { synonyms: ['unhappy', 'sorrowful', 'gloomy'], antonyms: ['happy', 'glad'] },
  important: { synonyms: ['significant', 'vital', 'key'], antonyms: ['trivial', 'minor'] },
  show: { synonyms: ['display', 'present', 'reveal'], antonyms: ['hide', 'conceal'] },
  hide: { synonyms: ['conceal', 'cover'], antonyms: ['show', 'reveal'] },
  make: { synonyms: ['create', 'build', 'produce'], antonyms: ['destroy'] },
  use: { synonyms: ['apply', 'employ', 'utilise'], antonyms: ['discard'] },
  get: { synonyms: ['obtain', 'receive', 'gain'], antonyms: ['lose', 'give'] },
  give: { synonyms: ['provide', 'offer', 'grant'], antonyms: ['take', 'receive'] },
  start: { synonyms: ['begin', 'commence', 'launch'], antonyms: ['end', 'finish'] },
  end: { synonyms: ['finish', 'conclude', 'close'], antonyms: ['start', 'begin'] },
  change: { synonyms: ['alter', 'modify', 'adjust'], antonyms: ['keep', 'preserve'] },
  keep: { synonyms: ['retain', 'hold', 'preserve'], antonyms: ['discard', 'release'] },
  help: { synonyms: ['assist', 'aid', 'support'], antonyms: ['hinder'] },
  think: { synonyms: ['believe', 'consider', 'reckon'], antonyms: [] },
  say: { synonyms: ['state', 'declare', 'remark'], antonyms: [] },
  ask: { synonyms: ['inquire', 'question', 'request'], antonyms: ['answer'] },
  answer: { synonyms: ['reply', 'respond'], antonyms: ['ask', 'question'] },
  new: { synonyms: ['fresh', 'novel', 'recent'], antonyms: ['old'] },
  old: { synonyms: ['aged', 'ancient', 'former'], antonyms: ['new'] },
  strong: { synonyms: ['sturdy', 'robust', 'powerful'], antonyms: ['weak'] },
  weak: { synonyms: ['feeble', 'fragile'], antonyms: ['strong'] },
  easy: { synonyms: ['simple', 'effortless'], antonyms: ['hard', 'difficult'] },
  hard: { synonyms: ['difficult', 'tough', 'solid'], antonyms: ['easy', 'soft'] },
  clear: { synonyms: ['plain', 'obvious', 'evident'], antonyms: ['unclear', 'vague'] },
  right: { synonyms: ['correct', 'proper'], antonyms: ['wrong', 'left'] },
  wrong: { synonyms: ['incorrect', 'mistaken'], antonyms: ['right', 'correct'] },
  true: { synonyms: ['accurate', 'genuine'], antonyms: ['false'] },
  false: { synonyms: ['untrue', 'fake'], antonyms: ['true'] },
  often: { synonyms: ['frequently', 'regularly'], antonyms: ['rarely', 'seldom'] },
  always: { synonyms: ['constantly', 'forever'], antonyms: ['never'] },
  never: { synonyms: ['not ever'], antonyms: ['always'] },
  many: { synonyms: ['numerous', 'several'], antonyms: ['few'] },
  few: { synonyms: ['scant', 'sparse'], antonyms: ['many'] },
  beautiful: { synonyms: ['lovely', 'pretty', 'gorgeous'], antonyms: ['ugly'] },
  idea: { synonyms: ['notion', 'concept', 'thought'], antonyms: [] },
  problem: { synonyms: ['issue', 'difficulty', 'trouble'], antonyms: ['solution'] },
  result: { synonyms: ['outcome', 'consequence'], antonyms: ['cause'] },
  way: { synonyms: ['method', 'manner', 'route'], antonyms: [] },
  work: { synonyms: ['labour', 'effort', 'task'], antonyms: ['rest', 'play'] },
};

export function thesaurusLookup(word: string): {
  word: string;
  synonyms: string[];
  antonyms: string[];
  found: boolean;
} {
  const key = word
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}'-]/gu, '');
  const entry = THESAURUS[key];
  // Reverse lookup: a word listed as a synonym suggests its headword back.
  const reverse = Object.entries(THESAURUS)
    .filter(([, v]) => v.synonyms.includes(key))
    .map(([k]) => k);
  const synonyms = [...new Set([...(entry?.synonyms ?? []), ...reverse])].filter((s) => s !== key);
  return {
    word: key,
    synonyms,
    antonyms: entry?.antonyms ?? [],
    found: Boolean(entry || reverse.length),
  };
}

export const THESAURUS_WORDS = Object.keys(THESAURUS).sort();

/* ---------------- Comments ---------------- */

export interface CommentReply {
  author: string;
  body: string;
  createdAt: number;
  likedBy: string[];
}
export interface DocumentComment {
  id: string;
  author: string;
  body: string;
  createdAt: number;
  resolved: boolean;
  likedBy: string[];
  replies: CommentReply[];
  quote: string;
}

export function extractMentions(body: string): string[] {
  return [
    ...new Set([...body.matchAll(/@([\p{L}\p{N}_.-]+)/gu)].flatMap((m) => (m[1] ? [m[1]] : []))),
  ];
}

function normalizeReply(raw: unknown): CommentReply {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    author: str(r.author, 120) || 'Anonymous',
    body: str(r.body),
    createdAt: num(r.createdAt, Date.now()),
    likedBy: arr(r.likedBy)
      .map((v) => str(v, 120))
      .filter(Boolean),
  };
}

export function normalizeComment(raw: unknown): DocumentComment {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    id: str(r.id, 80) || `comment-${Math.random().toString(36).slice(2, 10)}`,
    author: str(r.author, 120) || 'Anonymous',
    body: str(r.body),
    createdAt: num(r.createdAt, Date.now()),
    resolved: bool(r.resolved),
    likedBy: arr(r.likedBy)
      .map((v) => str(v, 120))
      .filter(Boolean),
    replies: arr(r.replies).map(normalizeReply),
    quote: str(r.quote, 500),
  };
}

export type CommentOp =
  | { kind: 'add'; comment: unknown }
  | { kind: 'reply'; id: string; reply: unknown }
  | { kind: 'edit'; id: string; body: string }
  | { kind: 'resolve'; id: string; resolved: boolean }
  | { kind: 'like'; id: string; author: string }
  | { kind: 'delete'; id: string }
  | { kind: 'delete-resolved' }
  | { kind: 'delete-all' };

export function applyCommentOp(comments: DocumentComment[], op: CommentOp): DocumentComment[] {
  const list = comments.map(normalizeComment);
  switch (op.kind) {
    case 'add':
      return [...list, normalizeComment(op.comment)];
    case 'reply':
      return list.map((c) =>
        c.id === op.id ? { ...c, replies: [...c.replies, normalizeReply(op.reply)] } : c,
      );
    case 'edit':
      return list.map((c) => (c.id === op.id ? { ...c, body: str(op.body) } : c));
    case 'resolve':
      return list.map((c) => (c.id === op.id ? { ...c, resolved: op.resolved } : c));
    case 'like':
      return list.map((c) =>
        c.id === op.id
          ? {
              ...c,
              likedBy: c.likedBy.includes(op.author)
                ? c.likedBy.filter((a) => a !== op.author)
                : [...c.likedBy, op.author],
            }
          : c,
      );
    case 'delete':
      return list.filter((c) => c.id !== op.id);
    case 'delete-resolved':
      return list.filter((c) => !c.resolved);
    case 'delete-all':
      return [];
  }
}

/** Index of the next/previous comment relative to `current` (-1 = none). */
export function adjacentCommentIndex(
  comments: DocumentComment[],
  current: number,
  direction: 1 | -1,
): number {
  if (comments.length === 0) return -1;
  if (current < 0) return direction === 1 ? 0 : comments.length - 1;
  return (current + direction + comments.length) % comments.length;
}

/* ---------------- Revisions / tracking ---------------- */

export type RevisionKind = 'insert' | 'delete' | 'format' | 'move';
export interface DocumentRevision {
  id: string;
  kind: RevisionKind;
  author: string;
  createdAt: number;
  text: string;
  detail: string;
}
export type MarkupMode = 'simple' | 'all' | 'none' | 'original';
export const MARKUP_MODES: MarkupMode[] = ['simple', 'all', 'none', 'original'];

export function normalizeRevision(raw: unknown): DocumentRevision {
  const r = (raw ?? {}) as Record<string, unknown>;
  const kind = (['insert', 'delete', 'format', 'move'] as const).includes(r.kind as RevisionKind)
    ? (r.kind as RevisionKind)
    : 'insert';
  return {
    id: str(r.id, 80) || `rev-${Math.random().toString(36).slice(2, 10)}`,
    kind,
    author: str(r.author, 120) || 'Anonymous',
    createdAt: num(r.createdAt, Date.now()),
    text: str(r.text, 2000),
    detail: str(r.detail, 500),
  };
}

/** What accepting/rejecting does to the marked text. */
export function revisionOutcome(
  revision: DocumentRevision,
  action: 'accept' | 'reject',
): 'keep-text' | 'remove-text' {
  if (revision.kind === 'delete') return action === 'accept' ? 'remove-text' : 'keep-text';
  if (revision.kind === 'insert' || revision.kind === 'move')
    return action === 'accept' ? 'keep-text' : 'remove-text';
  return 'keep-text'; // format: text always stays
}

export interface MarkupFilter {
  mode: MarkupMode;
  showComments: boolean;
  showInsertionsDeletions: boolean;
  showFormatting: boolean;
  authors: string[]; // empty = all
}

export const DEFAULT_MARKUP_FILTER: MarkupFilter = {
  mode: 'all',
  showComments: true,
  showInsertionsDeletions: true,
  showFormatting: true,
  authors: [],
};

export function visibleRevisions(
  revisions: DocumentRevision[],
  filter: MarkupFilter,
): DocumentRevision[] {
  if (filter.mode === 'none' || filter.mode === 'original') return [];
  return revisions.filter((rev) => {
    if (filter.authors.length && !filter.authors.includes(rev.author)) return false;
    if (rev.kind === 'format') return filter.showFormatting;
    return filter.showInsertionsDeletions;
  });
}

export function reviewingSummary(revisions: DocumentRevision[], comments: DocumentComment[]) {
  const byAuthor = new Map<string, number>();
  for (const rev of revisions) byAuthor.set(rev.author, (byAuthor.get(rev.author) ?? 0) + 1);
  return {
    total: revisions.length,
    insertions: revisions.filter((r) => r.kind === 'insert').length,
    deletions: revisions.filter((r) => r.kind === 'delete').length,
    formatting: revisions.filter((r) => r.kind === 'format').length,
    moves: revisions.filter((r) => r.kind === 'move').length,
    comments: comments.length,
    unresolvedComments: comments.filter((c) => !c.resolved).length,
    authors: [...byAuthor.entries()].map(([author, count]) => ({ author, count })),
  };
}

/* ---------------- Compare / combine ---------------- */

function tokenize(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

/** Word-level diff (LCS) of two texts as insert/delete revisions. */
export function compareDocuments(
  original: string,
  revised: string,
  options: { author?: string; ignoreCase?: boolean; ignoreWhitespace?: boolean } = {},
): DocumentRevision[] {
  const norm = (t: string) => {
    let out = options.ignoreWhitespace ? t.replace(/\s+/g, ' ') : t;
    if (options.ignoreCase) out = out.toLowerCase();
    return out;
  };
  const a = tokenize(norm(original));
  const b = tokenize(norm(revised));
  const m = a.length;
  const n = b.length;
  // Cap the DP table; beyond this, fall back to whole-text replace.
  if (m * n > 4_000_000) {
    return original === revised
      ? []
      : [
          normalizeRevision({
            kind: 'delete',
            author: options.author,
            text: original.slice(0, 2000),
          }),
          normalizeRevision({
            kind: 'insert',
            author: options.author,
            text: revised.slice(0, 2000),
          }),
        ];
  }
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      dp[i]![j] =
        a[i] === b[j]
          ? (dp[i + 1]![j + 1] ?? 0) + 1
          : Math.max(dp[i + 1]![j] ?? 0, dp[i]![j + 1] ?? 0);
  const revisions: DocumentRevision[] = [];
  let pending: { kind: RevisionKind; text: string } | null = null;
  const flush = () => {
    if (pending && pending.text.trim())
      revisions.push(
        normalizeRevision({
          kind: pending.kind,
          author: options.author,
          text: pending.text.trim(),
        }),
      );
    pending = null;
  };
  const push = (kind: RevisionKind, text: string) => {
    if (pending?.kind === kind) pending.text += text;
    else {
      flush();
      pending = { kind, text };
    }
  };
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      flush();
      i++;
      j++;
    } else if ((dp[i + 1]![j] ?? 0) >= (dp[i]![j + 1] ?? 0)) push('delete', a[i++] ?? '');
    else push('insert', b[j++] ?? '');
  }
  while (i < m) push('delete', a[i++] ?? '');
  while (j < n) push('insert', b[j++] ?? '');
  flush();
  return revisions;
}

/** Combine revision sets from multiple documents, deduped by id. */
export function combineRevisions(sets: DocumentRevision[][]): DocumentRevision[] {
  const seen = new Set<string>();
  const out: DocumentRevision[] = [];
  for (const set of sets)
    for (const rev of set.map(normalizeRevision))
      if (!seen.has(rev.id)) {
        seen.add(rev.id);
        out.push(rev);
      }
  return out.sort((x, y) => x.createdAt - y.createdAt);
}

/* ---------------- Proofing options & dictionaries ---------------- */

export interface ProofingOptions {
  checkAsYouType: boolean;
  markGrammar: boolean;
  ignoreUppercase: boolean;
  ignoreNumbers: boolean;
  ignoreUrls: boolean;
  flagRepeatedWords: boolean;
  customWords: string[];
  excludeWords: string[];
  ignoreAll: string[];
}

export const DEFAULT_PROOFING_OPTIONS: ProofingOptions = {
  checkAsYouType: true,
  markGrammar: true,
  ignoreUppercase: false,
  ignoreNumbers: true,
  ignoreUrls: true,
  flagRepeatedWords: true,
  customWords: [],
  excludeWords: [],
  ignoreAll: [],
};

export function normalizeProofingOptions(raw: unknown): ProofingOptions {
  const r = (raw ?? {}) as Record<string, unknown>;
  const words = (v: unknown) => [
    ...new Set(
      arr(v)
        .map((w) => str(w, 80).trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  return {
    checkAsYouType: r.checkAsYouType !== false,
    markGrammar: r.markGrammar !== false,
    ignoreUppercase: bool(r.ignoreUppercase),
    ignoreNumbers: r.ignoreNumbers !== false,
    ignoreUrls: r.ignoreUrls !== false,
    flagRepeatedWords: r.flagRepeatedWords !== false,
    customWords: words(r.customWords),
    excludeWords: words(r.excludeWords),
    ignoreAll: words(r.ignoreAll),
  };
}

export interface ProofingIssueLike {
  id: string;
  category: string;
  excerpt?: string;
  message?: string;
}

/** Apply dictionaries/options to proofing issues (ignore-all, custom words…). */
export function filterProofingIssues<T extends ProofingIssueLike>(
  issues: T[],
  options: ProofingOptions,
): T[] {
  return issues.filter((issue) => {
    const excerpt = (issue.excerpt ?? '').trim().toLowerCase();
    if (excerpt && options.ignoreAll.includes(excerpt)) return false;
    if (issue.category === 'spelling' && excerpt) {
      if (options.customWords.includes(excerpt)) return false;
      if (
        options.ignoreUppercase &&
        (issue.excerpt ?? '') === (issue.excerpt ?? '').toUpperCase() &&
        /[A-Z]/.test(issue.excerpt ?? '')
      )
        return false;
      if (options.ignoreNumbers && /\d/.test(excerpt)) return false;
      if (options.ignoreUrls && /^(https?:\/\/|www\.)/.test(excerpt)) return false;
    }
    if (!options.flagRepeatedWords && /repeated/i.test(issue.message ?? '')) return false;
    if (!options.markGrammar && issue.category === 'grammar') return false;
    return true;
  });
}

/** Words in the exclude dictionary that appear in text (always flagged). */
export function excludedWordHits(text: string, options: ProofingOptions): string[] {
  const lower = ` ${text.toLowerCase()} `;
  return options.excludeWords.filter((w) => lower.includes(` ${w} `) || lower.includes(` ${w}.`));
}

/* ---------------- Protect / restrict editing ---------------- */

export type ProtectMode = 'none' | 'read-only' | 'comments' | 'revisions' | 'form-filling';
export const PROTECT_MODES: ProtectMode[] = [
  'none',
  'read-only',
  'comments',
  'revisions',
  'form-filling',
];

export interface ProtectSettings {
  mode: ProtectMode;
  allowedStyles: string[];
  editableRanges: Array<{ from: number; to: number; who: string }>;
  hasPassword: boolean;
  trackChangesLocked: boolean;
}

export function normalizeProtect(raw: unknown): ProtectSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    mode: PROTECT_MODES.includes(r.mode as ProtectMode) ? (r.mode as ProtectMode) : 'none',
    allowedStyles: arr(r.allowedStyles)
      .map((v) => str(v, 80))
      .filter(Boolean),
    editableRanges: arr(r.editableRanges).map((v) => {
      const range = (v ?? {}) as Record<string, unknown>;
      return { from: num(range.from), to: num(range.to), who: str(range.who, 120) };
    }),
    hasPassword: bool(r.hasPassword),
    trackChangesLocked: bool(r.trackChangesLocked),
  };
}

export function canEdit(
  settings: ProtectSettings,
  action: 'edit' | 'comment' | 'revise' | 'fill-form' | 'format',
  context: { pos?: number; author?: string; styleId?: string } = {},
): { allowed: boolean; reason: string } {
  if (settings.mode === 'none') return { allowed: true, reason: 'unprotected' };
  if (
    context.pos !== undefined &&
    settings.editableRanges.some(
      (range) =>
        (context.pos ?? -1) >= range.from &&
        (context.pos ?? -1) <= range.to &&
        (!range.who || range.who === context.author),
    )
  )
    return { allowed: true, reason: 'editable-range' };
  if (action === 'format' && context.styleId && settings.allowedStyles.includes(context.styleId))
    return { allowed: true, reason: 'allowed-style' };
  const allowedByMode: Record<ProtectMode, string[]> = {
    none: ['edit', 'comment', 'revise', 'fill-form', 'format'],
    'read-only': [],
    comments: ['comment'],
    revisions: ['revise', 'comment'],
    'form-filling': ['fill-form'],
  };
  const allowed = allowedByMode[settings.mode].includes(action);
  return { allowed, reason: allowed ? settings.mode : `blocked-by-${settings.mode}` };
}

export function reviewCatalogue() {
  return {
    markupModes: MARKUP_MODES,
    protectModes: PROTECT_MODES,
    thesaurusWords: THESAURUS_WORDS,
    defaultProofingOptions: DEFAULT_PROOFING_OPTIONS,
    defaultMarkupFilter: DEFAULT_MARKUP_FILTER,
  };
}
