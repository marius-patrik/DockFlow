import type { Token } from './merge-artefacts';

export function tokenizeWhatsNew(text: string): Token[] {
  const tokens: Token[] = [];
  const cursor = { pos: 0, line: 1 };
  const readString = (quote: string): Token => {
    const startLine = cursor.line;
    cursor.pos++;
    let value = '';
    while (cursor.pos < text.length && text[cursor.pos] !== quote) {
      if (text[cursor.pos] === '\\') {
        value += text[cursor.pos + 1] ?? '';
        cursor.pos += 2;
      } else {
        if (text[cursor.pos] === '\n') cursor.line++;
        value += text[cursor.pos++];
      }
    }
    cursor.pos++; // closing quote (or EOF)
    return { kind: 'string', value, line: startLine };
  };
  const skipComment = (): boolean => {
    if (text.startsWith('//', cursor.pos)) {
      while (cursor.pos < text.length && text[cursor.pos] !== '\n') cursor.pos++;
      return true;
    }
    if (text.startsWith('/*', cursor.pos)) {
      const end = text.indexOf('*/', cursor.pos + 2);
      const stop = end === -1 ? text.length : end + 2;
      cursor.line += text.slice(cursor.pos, stop).split('\n').length - 1;
      cursor.pos = stop;
      return true;
    }
    return false;
  };
  while (cursor.pos < text.length) {
    const ch = text[cursor.pos]!;
    if (ch === '\n') {
      cursor.line++;
      cursor.pos++;
    } else if (/\s/.test(ch)) cursor.pos++;
    else if (skipComment()) continue;
    else if (ch === "'" || ch === '"' || ch === '`') tokens.push(readString(ch));
    else if (/[A-Za-z_$]/.test(ch)) {
      const start = cursor.pos;
      while (cursor.pos < text.length && /[\w$]/.test(text[cursor.pos]!)) cursor.pos++;
      tokens.push({ kind: 'ident', value: text.slice(start, cursor.pos), line: cursor.line });
    } else {
      tokens.push({ kind: 'punct', value: ch, line: cursor.line });
      cursor.pos++;
    }
  }
  return tokens;
}
