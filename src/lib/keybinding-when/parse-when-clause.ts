import type { ParseWhenClauseResult, WhenClauseNode, WhenClauseValue } from './when-clause-types';

type Token =
  | { kind: 'identifier'; value: string }
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'regex'; pattern: string; flags: string }
  | { kind: 'operator'; value: '&&' | '||' | '!' | '==' | '!=' | '=~' | '(' | ')' };

function tokenize(source: string): Token[] | string {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i];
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
          pattern += source[i] + source[i + 1];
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
      while (i < source.length && /[a-z]/.test(source[i])) {
        flags += source[i];
        i += 1;
      }
      try {
        new RegExp(pattern, flags);
      } catch {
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

/**
 * Parse a when-clause expression (`editorTextFocus && !inputFocus`,
 * `activePanelId == 'terminal'`, `'terminal' in openPanelIds`, …).
 * Malformed input returns an error string, never throws.
 */
export function parseWhenClause(source: string): ParseWhenClauseResult {
  const trimmed = source.trim();
  if (!trimmed) return { ok: false, error: 'Empty when clause' };
  const tokens = tokenize(trimmed);
  if (typeof tokens === 'string') return { ok: false, error: tokens };
  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const isOperator = (value: string): boolean => {
    const token = peek();
    return token?.kind === 'operator' && token.value === value;
  };

  function parseValue(): { value: WhenClauseValue } | { error: string } {
    const token = peek();
    if (!token) return { error: 'Expected a value' };
    if (token.kind === 'string' || token.kind === 'number') {
      pos += 1;
      return { value: token.value };
    }
    if (token.kind === 'identifier' && (token.value === 'true' || token.value === 'false')) {
      pos += 1;
      return { value: token.value === 'true' };
    }
    return { error: 'Expected a string, number, true or false' };
  }

  function parsePrimary(): WhenClauseNode | string {
    const token = peek();
    if (!token) return 'Unexpected end of expression';
    if (isOperator('(')) {
      pos += 1;
      const inner = parseOr();
      if (typeof inner === 'string') return inner;
      if (!isOperator(')')) return "Expected ')'";
      pos += 1;
      return inner;
    }
    // `'terminal' in openPanelIds` — literal on the left.
    if (token.kind === 'string' || token.kind === 'number') {
      const parsed = parseValue();
      if ('error' in parsed) return parsed.error;
      const value = parsed.value;
      const next = peek();
      if (next?.kind === 'identifier' && next.value === 'in') {
        pos += 1;
        const key = peek();
        if (key?.kind !== 'identifier') return "Expected a context key after 'in'";
        pos += 1;
        return { kind: 'in', value, name: key.value };
      }
      return "A literal is only allowed on the left of 'in'";
    }
    if (token.kind !== 'identifier') return 'Expected a context key';
    const name = token.value;
    pos += 1;
    const next = peek();
    if (next?.kind === 'operator' && (next.value === '==' || next.value === '!=')) {
      pos += 1;
      const parsed = parseValue();
      if ('error' in parsed) return parsed.error;
      return {
        kind: next.value === '==' ? 'equals' : 'not-equals',
        name,
        value: parsed.value,
      };
    }
    if (next?.kind === 'operator' && next.value === '=~') {
      pos += 1;
      const regex = peek();
      if (regex?.kind !== 'regex') return 'Expected a regex literal after =~';
      pos += 1;
      return { kind: 'matches', name, pattern: regex.pattern, flags: regex.flags };
    }
    return { kind: 'key', name };
  }

  function parseUnary(): WhenClauseNode | string {
    if (isOperator('!')) {
      pos += 1;
      const inner = parseUnary();
      if (typeof inner === 'string') return inner;
      return { kind: 'not', expr: inner };
    }
    return parsePrimary();
  }

  function parseAnd(): WhenClauseNode | string {
    let left = parseUnary();
    if (typeof left === 'string') return left;
    while (isOperator('&&')) {
      pos += 1;
      const right = parseUnary();
      if (typeof right === 'string') return right;
      left = { kind: 'and', left, right };
    }
    return left;
  }

  function parseOr(): WhenClauseNode | string {
    let left = parseAnd();
    if (typeof left === 'string') return left;
    while (isOperator('||')) {
      pos += 1;
      const right = parseAnd();
      if (typeof right === 'string') return right;
      left = { kind: 'or', left, right };
    }
    return left;
  }

  const node = parseOr();
  if (typeof node === 'string') return { ok: false, error: node };
  if (pos < tokens.length) return { ok: false, error: 'Unexpected trailing input' };
  return { ok: true, node };
}
