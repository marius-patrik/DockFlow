import { REGEX_AFTER_WORD } from './merge-artefacts-code';

export function maskCode(text: string): string {
  const out = text.split('');
  const blank = (i: number) => {
    if (out[i] !== '\n') out[i] = ' ';
  };
  type State = 'normal' | 'line-comment' | 'block-comment' | 'string' | 'template' | 'regex';
  let state: State = 'normal';
  let quote = '';
  let braceDepth = 0;
  const templateDepths: number[] = [];
  let prevSignificant = '';
  let prevWord = '';
  let wordStart = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1] ?? '';
    if (state === 'line-comment') {
      if (ch === '\n') state = 'normal';
      else blank(i);
      continue;
    }
    if (state === 'block-comment') {
      if (ch === '*' && next === '/') {
        blank(i);
        blank(i + 1);
        i++;
        state = 'normal';
      } else blank(i);
      continue;
    }
    if (state === 'string') {
      if (ch === '\n') {
        state = 'normal';
        continue;
      }
      blank(i);
      if (ch === '\\' && next && next !== '\n') {
        blank(i + 1);
        i++;
      } else if (ch === quote) {
        state = 'normal';
        prevSignificant = quote;
        prevWord = '';
        wordStart = -1;
      }
      continue;
    }
    if (state === 'template') {
      if (ch === '\\') {
        blank(i);
        if (next) blank(i + 1);
        i++;
      } else if (ch === '`') {
        blank(i);
        state = 'normal';
        prevSignificant = '`';
        prevWord = '';
        wordStart = -1;
      } else if (ch === '$' && next === '{') {
        blank(i);
        blank(i + 1);
        i++;
        templateDepths.push(braceDepth);
        braceDepth = 0;
        state = 'normal';
        prevSignificant = '{';
        prevWord = '';
        wordStart = -1;
      } else blank(i);
      continue;
    }
    if (state === 'regex') {
      if (ch === '\n') {
        state = 'normal';
        continue;
      }
      blank(i);
      if (ch === '\\' && next) {
        blank(i + 1);
        i++;
      } else if (ch === '[') {
        // Character class: a `/` inside does not end the literal.
        i++;
        while (i < text.length && text[i] !== ']' && text[i] !== '\n') {
          blank(i);
          if (text[i] === '\\' && text[i + 1]) blank(++i);
          i++;
        }
        if (text[i] === ']') blank(i);
      } else if (ch === '/') {
        state = 'normal';
        prevSignificant = '/';
        prevWord = '';
        wordStart = -1;
      }
      continue;
    }
    // Normal code.
    if (ch === '/' && next === '/') {
      blank(i);
      blank(i + 1);
      i++;
      state = 'line-comment';
      continue;
    }
    if (ch === '/' && next === '*') {
      blank(i);
      blank(i + 1);
      i++;
      state = 'block-comment';
      continue;
    }
    if (ch === "'" || ch === '"') {
      blank(i);
      quote = ch;
      state = 'string';
      continue;
    }
    if (ch === '`') {
      blank(i);
      state = 'template';
      continue;
    }
    if (
      ch === '/' &&
      (prevSignificant === '' ||
        '(,=:[!&|?{};+-*%<>^~'.includes(prevSignificant) ||
        REGEX_AFTER_WORD.has(wordStart >= 0 ? text.slice(wordStart, i).trim() : prevWord))
    ) {
      blank(i);
      state = 'regex';
      continue;
    }
    if (ch === '{') braceDepth++;
    else if (ch === '}') {
      if (templateDepths.length > 0 && braceDepth === 0) {
        blank(i);
        braceDepth = templateDepths.pop() ?? 0;
        state = 'template';
        continue;
      }
      braceDepth = Math.max(0, braceDepth - 1);
    }
    const code = ch.charCodeAt(0);
    const isWord =
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      ch === '_' ||
      ch === '$';
    if (isWord) {
      if (wordStart < 0) wordStart = i;
    } else if (ch !== ' ' && ch !== '\t' && ch !== '\n' && ch !== '\r') {
      wordStart = -1;
      prevWord = '';
    } else if (wordStart >= 0) {
      prevWord = text.slice(wordStart, i);
      wordStart = -1;
    }
    if (ch !== ' ' && ch !== '\t' && ch !== '\n' && ch !== '\r') prevSignificant = ch;
  }
  return out.join('');
}
