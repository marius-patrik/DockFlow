import { normalizeProofingOptions } from './normalize-proofing-options';
import type { ProofingOptions, ProtectSettings } from './review';

export const PROOFING_LANGUAGES = ['en', 'cs', 'sk', 'de', 'fr', 'es'] as const;

export type ProofingLanguage = (typeof PROOFING_LANGUAGES)[number] | 'und';

export const STOPWORDS: Record<string, string[]> = {
  en: ['the', 'and', 'of', 'to', 'in', 'is', 'you', 'that', 'it', 'for', 'with', 'as', 'are'],
  cs: ['a', 'se', 'na', 'je', 'to', 'v', 's', 'z', 'do', 'pro', 'že', 'by', 'k'],
  sk: ['a', 'sa', 'na', 'je', 'to', 'v', 's', 'z', 'do', 'pre', 'že', 'by', 'k'],
  de: ['der', 'die', 'und', 'in', 'den', 'von', 'zu', 'mit', 'sich', 'des', 'auf', 'ist'],
  fr: ['le', 'la', 'de', 'des', 'et', 'à', 'un', 'une', 'est', 'pour', 'dans', 'qui'],
  es: ['el', 'la', 'de', 'los', 'y', 'en', 'un', 'una', 'es', 'para', 'con', 'que'],
};

export const DIACRITICS: Record<string, string> = {
  cs: 'ěščřžýáíéůúďťň',
  sk: 'äľĺôŕšťžýáíéú',
  de: 'äöüß',
  fr: 'àâçéèêëîïôùûüÿæœ',
  es: 'áéíóúñü¡¿',
};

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

/** Frequently confused word pairs flagged when the option is on. */
export const CONFUSED: Array<[RegExp, string]> = [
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

export type ProofingAction =
  'ignore' | 'ignore-all' | 'add-to-dictionary' | 'change' | 'change-all';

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

export const AUTHOR_COLOURS = [
  '#c0392b',
  '#2471a3',
  '#1e8449',
  '#7d3c98',
  '#b9770e',
  '#148f77',
  '#a93226',
  '#2e4053',
];

export interface ReadAloudSettings {
  rate: number;
  voice: string;
  highlight: 'word' | 'sentence' | 'none';
}

/** Deterministic glossary; unknown words pass through, never invented. */
export const GLOSSARY: Record<string, Record<string, string>> = {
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

export interface ProtectionSession extends ProtectSettings {
  enforcing: boolean;
  passwordGate: string;
  blockedAuthors: string[];
}
export { adjacentRevisionIndex } from './adjacent-revision-index';
export { applyProofingAction } from './apply-proofing-action';
export { detectProofingLanguage } from './detect-proofing-language';
export { normalizeProofingSession } from './normalize-proofing-session';
export { normalizeProtectionSession } from './normalize-protection-session';
export { normalizeReadAloud } from './normalize-read-aloud';
export { normalizeTrackDisplay } from './normalize-track-display';
export { authorColour } from './review-session-author-colour';
export { runProofingCheck } from './run-proofing-check';
export { settleComparedRevision } from './settle-compared-revision';
export { splitReadAloudSentences } from './split-read-aloud-sentences';
export { startProtection } from './start-protection';
export { stopProtection } from './stop-protection';
export { translateGlossary } from './translate-glossary';
