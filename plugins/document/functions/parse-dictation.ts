import { COMMANDS, type Command, type DictationSegment, LITERAL, PHRASES } from './dictation';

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
