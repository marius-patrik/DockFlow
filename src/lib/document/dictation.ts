/**
 * Dictation command engine (Word Dictate parity): turns a recognised
 * transcript into ordered text/action segments. Punctuation commands in
 * English, Czech and Slovak; spoken punctuation attaches to the
 * preceding word and sentence-ending punctuation capitalises the next
 * word. Pure — shared by the Dictate bar and `document.dictation.parse`.
 */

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

/**
 * First-run dictation language for anyone: the first preferred
 * language (app locale, then browser languages) that dictation
 * supports — exact tag first, then primary subtag — else English.
 */
export function defaultDictationLanguage(preferred: readonly string[]): string {
  const supported = dictationLanguages().map((language) => language.code);
  for (const tag of preferred) {
    const exact = supported.find((code) => code.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const primary = tag.toLowerCase().split('-')[0];
    const byPrimary = supported.find((code) => code.toLowerCase().split('-')[0] === primary);
    if (byPrimary) return byPrimary;
  }
  return 'en-GB';
}

export function dictationLanguages(): DictationLanguage[] {
  return [
    { code: 'en-GB', label: 'English (UK)' },
    { code: 'en-US', label: 'English (US)' },
    { code: 'sk-SK', label: 'Slovenčina' },
    { code: 'cs-CZ', label: 'Čeština' },
    { code: 'de-DE', label: 'Deutsch' },
    { code: 'fr-FR', label: 'Français' },
  ];
}

type Command =
  | { type: 'punct'; text: string; sentenceEnd?: boolean; open?: boolean }
  | { type: 'action'; action: DictationAction };

/** Longest phrases first when matching. Keys are lower-case, diacritics kept. */
const COMMANDS: Record<string, Command> = {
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

const PHRASES = Object.keys(COMMANDS).sort((a, b) => b.split(' ').length - a.split(' ').length);
const LITERAL = new Set(['literal', 'doslova', 'doslovně']);

function capitalize(word: string): string {
  return word ? word[0]!.toLocaleUpperCase() + word.slice(1) : word;
}

/**
 * Parse one final transcript chunk. `capitalizeFirst` carries sentence
 * state across chunks (true at document/paragraph start).
 */
export function parseDictation(
  transcript: string,
  options: { capitalizeFirst?: boolean | undefined } = {},
): { segments: DictationSegment[]; capitalizeNext: boolean } {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  const segments: DictationSegment[] = [];
  let buffer = '';
  let capNext = options.capitalizeFirst ?? false;
  let allCapsNext = false;
  let glueNext = false; // after opening quote/paren: no leading space

  const flush = () => {
    if (buffer) segments.push({ kind: 'text', text: buffer });
    buffer = '';
  };
  const appendWord = (raw: string) => {
    let word = raw;
    if (allCapsNext) word = word.toLocaleUpperCase();
    else if (capNext) word = capitalize(word);
    allCapsNext = false;
    capNext = false;
    buffer += buffer && !glueNext ? ` ${word}` : word;
    glueNext = false;
  };

  for (let i = 0; i < words.length; i += 1) {
    const lower = words[i]!.toLocaleLowerCase().replace(/[.,!?;:]+$/, '');
    if (LITERAL.has(lower) && i + 1 < words.length) {
      i += 1;
      appendWord(words[i] ?? '');
      continue;
    }
    let matched: { phrase: string; command: Command } | null = null;
    for (const phrase of PHRASES) {
      const parts = phrase.split(' ');
      if (i + parts.length > words.length) continue;
      const candidate = words
        .slice(i, i + parts.length)
        .map((w) => w.toLocaleLowerCase().replace(/[.,!?;:]+$/, ''))
        .join(' ');
      if (candidate === phrase) {
        matched = { phrase, command: COMMANDS[phrase]! };
        break;
      }
    }
    if (!matched) {
      appendWord(words[i] ?? '');
      continue;
    }
    i += matched.phrase.split(' ').length - 1;
    const { command } = matched;
    if (command.type === 'punct') {
      if (command.open && buffer && !/[\s(“„[]$/.test(buffer)) buffer += ' ';
      buffer += command.text;
      glueNext = Boolean(command.open);
      if (command.sentenceEnd) capNext = true;
    } else if (command.action === 'capitalize-next') {
      capNext = true;
    } else if (command.action === 'all-caps-next') {
      allCapsNext = true;
    } else {
      flush();
      segments.push({ kind: 'action', action: command.action });
      if (command.action === 'new-paragraph' || command.action === 'new-line') capNext = true;
      glueNext = false;
    }
  }
  flush();
  return { segments, capitalizeNext: capNext };
}

/** Render segments to plain text (actions as paragraph/line breaks). */
export function dictationPlainText(segments: DictationSegment[]): string {
  return segments
    .map((segment) =>
      segment.kind === 'text'
        ? segment.text
        : segment.action === 'new-paragraph'
          ? '\n\n'
          : segment.action === 'new-line'
            ? '\n'
            : '',
    )
    .join('');
}

/** Command help rows for the Dictate bar, per UI language family. */
export function dictationCommandHelp(language: string): Array<[string, string]> {
  if (language.startsWith('sk'))
    return [
      ['bodka / čiarka / otáznik', '. , ?'],
      ['nový odsek / nový riadok', '¶ / ↵'],
      ['zmaž posledné slovo / zmaž vetu', '⌫'],
      ['doslova bodka', '„bodka“'],
    ];
  if (language.startsWith('cs'))
    return [
      ['tečka / čárka / otazník', '. , ?'],
      ['nový odstavec / nový řádek', '¶ / ↵'],
      ['smaž poslední slovo / smaž větu', '⌫'],
      ['doslovně tečka', '„tečka“'],
    ];
  return [
    ['period / comma / question mark', '. , ?'],
    ['new paragraph / new line', '¶ / ↵'],
    ['scratch that / delete last word', '⌫'],
    ['literal period', '“period”'],
  ];
}
