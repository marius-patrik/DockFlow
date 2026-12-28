/**
 * Review session engine (Word §9, slice 26): proofing check scopes and
 * actions, per-language grammar rule toggles, language detection,
 * do-not-check runs, change navigation, track-changes display options,
 * compare-result settling, read-aloud segmentation, glossary translation
 * and the protection session gate. Pure; rendered by the Review bar and
 * exposed through `document.review.*` (auto-MCP).
 */
import { analyzeProofing, type ProofingIssue } from './proofing';
import {
  type DocumentRevision,
  excludedWordHits,
  filterProofingIssues,
  normalizeProofingOptions,
  normalizeProtect,
  type ProofingOptions,
  type ProtectSettings,
} from './review';

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.slice(0, max) : '');

export const PROOFING_LANGUAGES = ['en', 'cs', 'sk', 'de', 'fr', 'es'] as const;
export type ProofingLanguage = (typeof PROOFING_LANGUAGES)[number] | 'und';

const STOPWORDS: Record<string, string[]> = {
  en: ['the', 'and', 'of', 'to', 'in', 'is', 'you', 'that', 'it', 'for', 'with', 'as', 'are'],
  cs: ['a', 'se', 'na', 'je', 'to', 'v', 's', 'z', 'do', 'pro', 'že', 'by', 'k'],
  sk: ['a', 'sa', 'na', 'je', 'to', 'v', 's', 'z', 'do', 'pre', 'že', 'by', 'k'],
  de: ['der', 'die', 'und', 'in', 'den', 'von', 'zu', 'mit', 'sich', 'des', 'auf', 'ist'],
  fr: ['le', 'la', 'de', 'des', 'et', 'à', 'un', 'une', 'est', 'pour', 'dans', 'qui'],
  es: ['el', 'la', 'de', 'los', 'y', 'en', 'un', 'una', 'es', 'para', 'con', 'que'],
};
const DIACRITICS: Record<string, string> = {
  cs: 'ěščřžýáíéůúďťň',
  sk: 'äľĺôŕšťžýáíéú',
  de: 'äöüß',
  fr: 'àâçéèêëîïôùûüÿæœ',
  es: 'áéíóúñü¡¿',
};

/** Detect proofing language from stopwords + diacritics; unknown → und. */
export function detectProofingLanguage(text: string): {
  language: ProofingLanguage;
  confidence: number;
} {
  const words = text.toLocaleLowerCase().match(/[\p{L}]+/gu) ?? [];
  if (words.length === 0) return { language: 'und', confidence: 0 };
  const scores = new Map<string, number>();
  for (const [lang, stops] of Object.entries(STOPWORDS)) {
    let score = words.filter((w) => stops.includes(w)).length * 2;
    const marks = DIACRITICS[lang] ?? '';
    for (const ch of text.toLocaleLowerCase()) if (marks.includes(ch)) score += 0.5;
    scores.set(lang, score);
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = ranked[0] ?? ['und', 0];
  if (bestScore <= 0) return { language: 'und', confidence: 0 };
  const total = ranked.reduce((sum, [, s]) => sum + s, 0);
  return {
    language: best as ProofingLanguage,
    confidence: Math.round((bestScore / Math.max(total, 1)) * 100) / 100,
  };
}

export interface ProofingSessionOptions extends ProofingOptions {
  frequentlyConfusedWords: boolean;
  /** Grammar rule toggles per language: rules listed are disabled. */
  disabledRules: Record<string, string[]>;
  selectionLanguage: ProofingLanguage;
  /** Paragraph indexes marked do-not-check for this run. */
  noProofRuns: number[];
}

export const DEFAULT_PROOFING_SESSION: ProofingSessionOptions = {
  ...normalizeProofingOptions({}),
  frequentlyConfusedWords: true,
  disabledRules: {},
  selectionLanguage: 'und',
  noProofRuns: [],
};

export function normalizeProofingSession(raw: unknown): ProofingSessionOptions {
  const r = (raw ?? {}) as Record<string, unknown>;
  const disabledRules: Record<string, string[]> = {};
  const rawRules = (r.disabledRules ?? {}) as Record<string, unknown>;
  for (const [lang, rules] of Object.entries(rawRules))
    disabledRules[lang.slice(0, 8)] = arr(rules)
      .map((v) => str(v, 60))
      .filter(Boolean)
      .slice(0, 64);
  const lang = str(r.selectionLanguage, 8);
  return {
    ...normalizeProofingOptions(r),
    frequentlyConfusedWords: r.frequentlyConfusedWords !== false,
    disabledRules,
    selectionLanguage: (PROOFING_LANGUAGES as readonly string[]).includes(lang)
      ? (lang as ProofingLanguage)
      : 'und',
    noProofRuns: arr(r.noProofRuns)
      .map((v) => Math.trunc(Number(v)))
      .filter((v) => Number.isFinite(v) && v >= 0)
      .slice(0, 512),
  };
}

/** Frequently confused word pairs flagged when the option is on. */
const CONFUSED: Array<[RegExp, string]> = [
  [/\btheir (is|are|was|were)\b/gi, 'there'],
  [/\bthere (house|car|book|dog|cat|name)\b/gi, 'their'],
  [/\byour welcome\b/gi, "you're welcome"],
  [/\bits a\b/gi, "it's a"],
  [/\bthen (me|him|her|us|them)\b/gi, 'than'],
  [/\beffect (the|a|an) (change|result|outcome)\b/gi, 'affect'],
];

export type ProofingScope =
  | { kind: 'document' }
  | { kind: 'selection'; fromParagraph: number; toParagraph: number }
  | { kind: 'recheck' };

/**
 * Run a proofing check: document, selection range, or recheck (recheck
 * ignores the ignore-all list so previously ignored words resurface).
 * Exclude-dictionary words always flag as spelling issues.
 */
export function runProofingCheck(
  paragraphs: string[],
  options: ProofingSessionOptions,
  scope: ProofingScope = { kind: 'document' },
): { issues: ProofingIssue[]; score: number; language: ProofingLanguage } {
  const inScope = (index: number) =>
    scope.kind !== 'selection' ||
    (index >= scope.fromParagraph && index <= scope.toParagraph);
  const scoped = paragraphs.map((text, index) =>
    inScope(index) && !options.noProofRuns.includes(index) ? text : '',
  );
  const result = analyzeProofing(scoped);
  const language =
    options.selectionLanguage !== 'und'
      ? options.selectionLanguage
      : detectProofingLanguage(paragraphs.join(' ')).language;
  const disabled = new Set(options.disabledRules[language] ?? []);
  const effective: ProofingOptions =
    scope.kind === 'recheck' ? { ...options, ignoreAll: [] } : options;
  let issues = filterProofingIssues(
    result.issues.map((issue) => ({
      ...issue,
      excerpt: scoped[issue.paragraph]?.slice(issue.start, issue.end) ?? issue.excerpt,
    })),
    effective,
  ).filter((issue) => !disabled.has(issue.rule));

  if (options.frequentlyConfusedWords) {
    scoped.forEach((text, paragraph) => {
      for (const [pattern, suggestion] of CONFUSED)
        for (const match of text.matchAll(pattern)) {
          const start = match.index ?? 0;
          issues.push({
            id: `confused-word:${paragraph}:${start}`,
            category: 'grammar',
            rule: 'confused-word',
            paragraph,
            start,
            end: start + match[0].length,
            excerpt: match[0],
            message: `Frequently confused: consider “${suggestion} …”.`,
          });
        }
    });
  }
  scoped.forEach((text, paragraph) => {
    for (const word of excludedWordHits(text, options)) {
      const start = text.toLocaleLowerCase().indexOf(word);
      issues.push({
        id: `exclude-dictionary:${paragraph}:${start}`,
        category: 'spelling',
        rule: 'exclude-dictionary',
        paragraph,
        start: Math.max(start, 0),
        end: Math.max(start, 0) + word.length,
        excerpt: word,
        message: `“${word}” is in the exclude dictionary.`,
      });
    }
  });
  issues = issues
    .filter((issue) => !disabled.has(issue.rule))
    .sort((a, b) => a.paragraph - b.paragraph || a.start - b.start);
  return { issues, score: result.score, language };
}

export type ProofingAction = 'ignore' | 'ignore-all' | 'add-to-dictionary' | 'change' | 'change-all';

/**
 * Apply a spelling-pane action. Returns the next options plus, for
 * change/change-all, every span to replace with the issue fix.
 */
export function applyProofingAction(
  paragraphs: string[],
  issue: ProofingIssue,
  action: ProofingAction,
  options: ProofingSessionOptions,
): {
  options: ProofingSessionOptions;
  replacements: Array<{ paragraph: number; start: number; end: number; fix: string }>;
} {
  const word = (paragraphs[issue.paragraph]?.slice(issue.start, issue.end) ?? '')
    .trim()
    .toLocaleLowerCase();
  const next = { ...options };
  const replacements: Array<{ paragraph: number; start: number; end: number; fix: string }> = [];
  if (action === 'ignore-all' && word)
    next.ignoreAll = [...new Set([...options.ignoreAll, word])];
  if (action === 'add-to-dictionary' && word)
    next.customWords = [...new Set([...options.customWords, word])];
  if ((action === 'change' || action === 'change-all') && issue.fix) {
    if (action === 'change') {
      replacements.push({
        paragraph: issue.paragraph,
        start: issue.start,
        end: issue.end,
        fix: issue.fix,
      });
    } else if (word) {
      const pattern = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
      paragraphs.forEach((text, paragraph) => {
        for (const match of text.matchAll(pattern))
          replacements.push({
            paragraph,
            start: match.index ?? 0,
            end: (match.index ?? 0) + match[0].length,
            fix: issue.fix as string,
          });
      });
    }
  }
  return { options: next, replacements };
}

/** Previous/next tracked-change navigation, wrapping. */
export function adjacentRevisionIndex(
  revisions: DocumentRevision[],
  current: number,
  direction: 1 | -1,
): number {
  if (revisions.length === 0) return -1;
  if (current < 0) return direction === 1 ? 0 : revisions.length - 1;
  return (current + direction + revisions.length) % revisions.length;
}

export interface TrackChangesDisplay {
  insertions: 'underline' | 'colour-only' | 'hidden';
  deletions: 'strikethrough' | 'balloon' | 'hidden';
  formatting: 'balloon' | 'inline' | 'hidden';
  balloons: boolean;
  colourByAuthor: boolean;
}

export const DEFAULT_TRACK_DISPLAY: TrackChangesDisplay = {
  insertions: 'underline',
  deletions: 'strikethrough',
  formatting: 'balloon',
  balloons: true,
  colourByAuthor: true,
};

export function normalizeTrackDisplay(raw: unknown): TrackChangesDisplay {
  const r = (raw ?? {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: T[], fallback: T): T =>
    allowed.includes(v as T) ? (v as T) : fallback;
  return {
    insertions: pick(r.insertions, ['underline', 'colour-only', 'hidden'], 'underline'),
    deletions: pick(r.deletions, ['strikethrough', 'balloon', 'hidden'], 'strikethrough'),
    formatting: pick(r.formatting, ['balloon', 'inline', 'hidden'], 'balloon'),
    balloons: r.balloons !== false,
    colourByAuthor: r.colourByAuthor !== false,
  };
}

const AUTHOR_COLOURS = [
  '#c0392b',
  '#2471a3',
  '#1e8449',
  '#7d3c98',
  '#b9770e',
  '#148f77',
  '#a93226',
  '#2e4053',
];

/** Deterministic per-author revision colour. */
export function authorColour(author: string): string {
  let hash = 0;
  for (const ch of author) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return AUTHOR_COLOURS[hash % AUTHOR_COLOURS.length] as string;
}

/** Accept/reject one revision inside a compare/combine result set. */
export function settleComparedRevision(
  revisions: DocumentRevision[],
  id: string,
  action: 'accept' | 'reject',
): { revisions: DocumentRevision[]; appliedText: string } {
  const target = revisions.find((r) => r.id === id);
  if (!target) return { revisions, appliedText: '' };
  const appliedText =
    action === 'accept'
      ? target.kind === 'insert'
        ? target.text
        : ''
      : target.kind === 'delete'
        ? target.text
        : '';
  return { revisions: revisions.filter((r) => r.id !== id), appliedText };
}

export interface ReadAloudSettings {
  rate: number;
  voice: string;
  highlight: 'word' | 'sentence' | 'none';
}

export function normalizeReadAloud(raw: unknown): ReadAloudSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const rate = Number(r.rate);
  return {
    rate: Number.isFinite(rate) ? Math.min(3, Math.max(0.5, rate)) : 1,
    voice: str(r.voice, 120),
    highlight: r.highlight === 'word' || r.highlight === 'none' ? r.highlight : 'sentence',
  };
}

/** Sentence segmentation for read-aloud with highlight spans. */
export function splitReadAloudSentences(
  text: string,
): Array<{ text: string; start: number; end: number }> {
  const out: Array<{ text: string; start: number; end: number }> = [];
  for (const match of text.matchAll(/[^.!?…]+[.!?…]+["”'’)]*\s*|\S[^.!?…]*$/g)) {
    const sentence = match[0];
    if (!sentence.trim()) continue;
    const start = match.index ?? 0;
    out.push({ text: sentence.trim(), start, end: start + sentence.length });
  }
  return out;
}

/** Deterministic glossary; unknown words pass through, never invented. */
const GLOSSARY: Record<string, Record<string, string>> = {
  hello: { cs: 'ahoj', sk: 'ahoj', de: 'hallo', fr: 'bonjour', es: 'hola' },
  document: { cs: 'dokument', sk: 'dokument', de: 'Dokument', fr: 'document', es: 'documento' },
  review: { cs: 'kontrola', sk: 'kontrola', de: 'Überprüfung', fr: 'révision', es: 'revisión' },
  save: { cs: 'uložit', sk: 'uložiť', de: 'speichern', fr: 'enregistrer', es: 'guardar' },
  open: { cs: 'otevřít', sk: 'otvoriť', de: 'öffnen', fr: 'ouvrir', es: 'abrir' },
  file: { cs: 'soubor', sk: 'súbor', de: 'Datei', fr: 'fichier', es: 'archivo' },
  word: { cs: 'slovo', sk: 'slovo', de: 'Wort', fr: 'mot', es: 'palabra' },
  thanks: { cs: 'díky', sk: 'vďaka', de: 'danke', fr: 'merci', es: 'gracias' },
  yes: { cs: 'ano', sk: 'áno', de: 'ja', fr: 'oui', es: 'sí' },
  no: { cs: 'ne', sk: 'nie', de: 'nein', fr: 'non', es: 'no' },
};

export function translateGlossary(
  text: string,
  from: ProofingLanguage,
  to: ProofingLanguage,
): { text: string; translated: number; unknown: string[] } {
  if (from === to || to === 'und') return { text, translated: 0, unknown: [] };
  const reverse = new Map<string, string>();
  if (from !== 'en' && from !== 'und')
    for (const [en, targets] of Object.entries(GLOSSARY))
      if (targets[from]) reverse.set(targets[from].toLocaleLowerCase(), en);
  let translated = 0;
  const unknown: string[] = [];
  const out = text.replace(/[\p{L}]+/gu, (word) => {
    const lower = word.toLocaleLowerCase();
    const en = from === 'en' || from === 'und' ? lower : reverse.get(lower);
    const hit = en ? (to === 'en' ? en : GLOSSARY[en]?.[to]) : undefined;
    if (!hit) {
      unknown.push(word);
      return word;
    }
    translated += 1;
    return word[0] === word[0]?.toLocaleUpperCase()
      ? hit[0].toLocaleUpperCase() + hit.slice(1)
      : hit;
  });
  return { text: out, translated, unknown: [...new Set(unknown)] };
}

/* ---------------- Protection session ---------------- */

export interface ProtectionSession extends ProtectSettings {
  enforcing: boolean;
  passwordGate: string;
  blockedAuthors: string[];
}

export function normalizeProtectionSession(raw: unknown): ProtectionSession {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    ...normalizeProtect(r),
    enforcing: r.enforcing === true,
    passwordGate: str(r.passwordGate, 64),
    blockedAuthors: arr(r.blockedAuthors)
      .map((v) => str(v, 120))
      .filter(Boolean)
      .slice(0, 64),
  };
}

/** Document-level UX gate hash (not cryptographic; stated in the plan). */
export function protectionGate(password: string): string {
  let hash = 5381;
  for (const ch of password) hash = ((hash * 33) ^ ch.codePointAt(0)!) >>> 0;
  return hash.toString(36);
}

export function startProtection(
  session: ProtectionSession,
  password: string,
): ProtectionSession {
  return {
    ...session,
    enforcing: true,
    hasPassword: password.length > 0,
    passwordGate: password ? protectionGate(password) : '',
  };
}

export function stopProtection(
  session: ProtectionSession,
  password: string,
): { session: ProtectionSession; stopped: boolean } {
  if (session.passwordGate && protectionGate(password) !== session.passwordGate)
    return { session, stopped: false };
  return { session: { ...session, enforcing: false, passwordGate: '' }, stopped: true };
}

export function reviewSessionCatalogue() {
  return {
    languages: PROOFING_LANGUAGES,
    defaultSession: DEFAULT_PROOFING_SESSION,
    defaultTrackDisplay: DEFAULT_TRACK_DISPLAY,
    authorColours: AUTHOR_COLOURS,
  };
}
