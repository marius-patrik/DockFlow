export type DictationAction =
  | 'new-paragraph'
  | 'new-line'
  | 'delete-word'
  | 'delete-sentence'
  | 'undo'
  | 'capitalize-next'
  | 'all-caps-next';

export type DictationSegment =
  { kind: 'text'; text: string } | { kind: 'action'; action: DictationAction };

export interface DictationLanguage {
  code: string;
  label: string;
}

export type Command =
  | { type: 'punct'; text: string; sentenceEnd?: boolean; open?: boolean }
  | { type: 'action'; action: DictationAction };

/** Longest phrases first when matching. Keys are lower-case, diacritics kept. */
export const COMMANDS: Record<string, Command> = {
  // English
  'full stop': { type: 'punct', text: '.', sentenceEnd: true },
  period: { type: 'punct', text: '.', sentenceEnd: true },
  comma: { type: 'punct', text: ',' },
  'question mark': { type: 'punct', text: '?', sentenceEnd: true },
  'exclamation mark': { type: 'punct', text: '!', sentenceEnd: true },
  'exclamation point': { type: 'punct', text: '!', sentenceEnd: true },
  colon: { type: 'punct', text: ':' },
  semicolon: { type: 'punct', text: ';' },
  ellipsis: { type: 'punct', text: '…' },
  hyphen: { type: 'punct', text: '-' },
  dash: { type: 'punct', text: ' —' },
  'open quote': { type: 'punct', text: '“', open: true },
  'close quote': { type: 'punct', text: '”' },
  'open parenthesis': { type: 'punct', text: '(', open: true },
  'close parenthesis': { type: 'punct', text: ')' },
  'open bracket': { type: 'punct', text: '[', open: true },
  'close bracket': { type: 'punct', text: ']' },
  'new paragraph': { type: 'action', action: 'new-paragraph' },
  'new line': { type: 'action', action: 'new-line' },
  'scratch that': { type: 'action', action: 'delete-sentence' },
  'delete last word': { type: 'action', action: 'delete-word' },
  'delete that': { type: 'action', action: 'delete-word' },
  undo: { type: 'action', action: 'undo' },
  'capitalize next': { type: 'action', action: 'capitalize-next' },
  'capitalise next': { type: 'action', action: 'capitalize-next' },
  'all caps': { type: 'action', action: 'all-caps-next' },
  // Slovak
  bodka: { type: 'punct', text: '.', sentenceEnd: true },
  čiarka: { type: 'punct', text: ',' },
  otáznik: { type: 'punct', text: '?', sentenceEnd: true },
  výkričník: { type: 'punct', text: '!', sentenceEnd: true },
  dvojbodka: { type: 'punct', text: ':' },
  bodkočiarka: { type: 'punct', text: ';' },
  'tri bodky': { type: 'punct', text: '…' },
  pomlčka: { type: 'punct', text: ' —' },
  spojovník: { type: 'punct', text: '-' },
  'otváracia úvodzovka': { type: 'punct', text: '„', open: true },
  'zatváracia úvodzovka': { type: 'punct', text: '“' },
  'otváracia zátvorka': { type: 'punct', text: '(', open: true },
  'zatváracia zátvorka': { type: 'punct', text: ')' },
  'nový odsek': { type: 'action', action: 'new-paragraph' },
  'nový riadok': { type: 'action', action: 'new-line' },
  'zmaž posledné slovo': { type: 'action', action: 'delete-word' },
  'zmaž vetu': { type: 'action', action: 'delete-sentence' },
  // Czech
  tečka: { type: 'punct', text: '.', sentenceEnd: true },
  čárka: { type: 'punct', text: ',' },
  otazník: { type: 'punct', text: '?', sentenceEnd: true },
  vykřičník: { type: 'punct', text: '!', sentenceEnd: true },
  dvojtečka: { type: 'punct', text: ':' },
  středník: { type: 'punct', text: ';' },
  'tři tečky': { type: 'punct', text: '…' },
  'otevírací uvozovka': { type: 'punct', text: '„', open: true },
  'zavírací uvozovka': { type: 'punct', text: '“' },
  'otevírací závorka': { type: 'punct', text: '(', open: true },
  'zavírací závorka': { type: 'punct', text: ')' },
  'nový odstavec': { type: 'action', action: 'new-paragraph' },
  'nový řádek': { type: 'action', action: 'new-line' },
  'smaž poslední slovo': { type: 'action', action: 'delete-word' },
  'smaž větu': { type: 'action', action: 'delete-sentence' },
};

export const PHRASES = Object.keys(COMMANDS).sort(
  (a, b) => b.split(' ').length - a.split(' ').length,
);

export const LITERAL = new Set(['literal', 'doslova', 'doslovně']);
export { defaultDictationLanguage } from './default-dictation-language';
export { dictationCommandHelp } from './dictation-command-help';
export { dictationLanguages } from './dictation-languages';
export { parseDictation } from './parse-dictation';
