import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
/** Tokenizer for when-clause expressions (.agents/notes/plans/vscode-when-clauses.md). */

export type WhenClauseToken =
  | { kind: 'identifier'; value: string }
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'regex'; pattern: string; flags: string }
  | { kind: 'operator'; value: '&&' | '||' | '!' | '==' | '!=' | '=~' | '(' | ')' };

export function tokenizeWhenClause(source: string): WhenClauseToken[] | string {
  const tokens: WhenClauseToken[] = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i] ?? '';
    if (/\s/.test(char)) {
      i += 1;
      continue;
    }
    const pair = source.slice(i, i + 2);
    if (pair === '&&' || pair === '||' || pair === '==' || pair === '!=' || pair === '=~') {
      tokens.push({ kind: 'operator', value: pair });
      i += 2;
      continue;
    }
    if (char === '!' || char === '(' || char === ')') {
      tokens.push({ kind: 'operator', value: char });
      i += 1;
      continue;
    }
    if (char === "'") {
      let value = '';
      i += 1;
      let closed = false;
      while (i < source.length) {
        if (source[i] === '\\' && i + 1 < source.length) {
          value += source[i + 1];
          i += 2;
        } else if (source[i] === "'") {
          closed = true;
          i += 1;
          break;
        } else {
          value += source[i];
          i += 1;
        }
      }
      if (!closed) return 'Unterminated string literal';
      tokens.push({ kind: 'string', value });
      continue;
    }
    if (char === '/') {
      let pattern = '';
      i += 1;
      let closed = false;
      while (i < source.length) {
        if (source[i] === '\\' && i + 1 < source.length) {
          pattern += (source[i] ?? '') + (source[i + 1] ?? '');
          i += 2;
        } else if (source[i] === '/') {
          closed = true;
          i += 1;
          break;
        } else {
          pattern += source[i];
          i += 1;
        }
      }
      if (!closed) return 'Unterminated regex literal';
      let flags = '';
      while (i < source.length && /[a-z]/.test(source[i] ?? '')) {
        flags += source[i];
        i += 1;
      }
      try {
        new RegExp(pattern, flags);
      } catch (error) {
        ignoreCaughtError(
          'validate when-clause regex',
          error,
          'an invalid user regex is reported to the caller as a parse error',
        );
        return `Invalid regex /${pattern}/${flags}`;
      }
      tokens.push({ kind: 'regex', pattern, flags });
      continue;
    }
    const rest = source.slice(i);
    const identifier = /^[A-Za-z_][A-Za-z0-9_.-]*/.exec(rest);
    if (identifier) {
      tokens.push({ kind: 'identifier', value: identifier[0] });
      i += identifier[0].length;
      continue;
    }
    const number = /^-?\d+(?:\.\d+)?/.exec(rest);
    if (number) {
      tokens.push({ kind: 'number', value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    return `Unexpected character '${char}'`;
  }
  return tokens;
}
