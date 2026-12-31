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

export const THESAURUS: Record<string, { synonyms: string[]; antonyms: string[] }> = {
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

export const THESAURUS_WORDS = Object.keys(THESAURUS).sort();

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

export type CommentOp =
  | { kind: 'add'; comment: unknown }
  | { kind: 'reply'; id: string; reply: unknown }
  | { kind: 'edit'; id: string; body: string }
  | { kind: 'resolve'; id: string; resolved: boolean }
  | { kind: 'like'; id: string; author: string }
  | { kind: 'delete'; id: string }
  | { kind: 'delete-resolved' }
  | { kind: 'delete-all' };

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

export interface ProofingIssueLike {
  id: string;
  category: string;
  excerpt?: string;
  message?: string;
}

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

export { adjacentCommentIndex } from './adjacent-comment-index';
export { applyCommentOp } from './apply-comment-op';
export { canEdit } from './can-edit';
export { combineRevisions } from './combine-revisions';
export { compareDocuments } from './compare-documents';
export { extractMentions } from './extract-mentions';
export { normalizeComment } from './normalize-comment';
export { normalizeProofingOptions } from './normalize-proofing-options';
export { normalizeProtect } from './normalize-protect';
export { normalizeRevision } from './normalize-revision';
export { reviewCatalogue } from './review-catalogue';
export { reviewingSummary } from './reviewing-summary';
export { revisionOutcome } from './revision-outcome';
export { thesaurusLookup } from './thesaurus-lookup';
export { visibleRevisions } from './visible-revisions';
export { wordCountStats } from './word-count-stats';
