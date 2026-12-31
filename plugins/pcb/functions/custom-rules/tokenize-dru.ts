import type { CustomRuleError, Token } from './custom-rules-types';

export function tokenizeDru(text: string): { tokens: Token[]; errors: CustomRuleError[] } {
  const tokens: Token[] = [];
  const errors: CustomRuleError[] = [];
  let line = 1;
  let column = 1;
  let i = 0;
  const advance = (count: number) => {
    for (let n = 0; n < count; n++) {
      if (text[i] === '\n') {
        line++;
        column = 1;
      } else column++;
      i++;
    }
  };
  while (i < text.length) {
    const ch = text[i] as string;
    if (/\s/.test(ch)) {
      advance(1);
      continue;
    }
    if (ch === '#') {
      while (i < text.length && text[i] !== '\n') advance(1);
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ kind: ch === '(' ? 'open' : 'close', value: ch, line, column });
      advance(1);
      continue;
    }
    if (ch === '"') {
      const startLine = line;
      const startColumn = column;
      advance(1);
      let value = '';
      let closed = false;
      while (i < text.length) {
        const c = text[i] as string;
        if (c === '\\' && i + 1 < text.length) {
          value += text[i + 1];
          advance(2);
        } else if (c === '"') {
          closed = true;
          advance(1);
          break;
        } else {
          value += c;
          advance(1);
        }
      }
      if (!closed)
        errors.push({ line: startLine, column: startColumn, message: 'Unclosed string' });
      tokens.push({ kind: 'string', value, line: startLine, column: startColumn });
      continue;
    }
    const startLine = line;
    const startColumn = column;
    let value = '';
    while (i < text.length && !/[\s()#"]/.test(text[i] as string)) {
      value += text[i];
      advance(1);
    }
    tokens.push({ kind: 'atom', value, line: startLine, column: startColumn });
  }
  return { tokens, errors };
}
