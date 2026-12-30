import { OPERATORS, ScriptError, type Token } from './script-types';

export function tokenizeLine(text: string, line: number, out: Token[]): void {
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    const rest = text.slice(i);
    const fstring = /^f(["'])/.exec(rest);
    if (fstring || ch === '"' || ch === "'") {
      const quote = (fstring ? fstring[1] : ch) as string;
      const start = i + (fstring ? 2 : 1);
      let j = start;
      let value = '';
      while (j < text.length && text[j] !== quote) {
        if (text[j] === '\\' && j + 1 < text.length) {
          const esc = text[j + 1] as string;
          value += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
          j += 2;
        } else {
          value += text[j];
          j++;
        }
      }
      if (j >= text.length) throw new ScriptError('unterminated string', line);
      out.push({ kind: fstring ? 'fstring' : 'string', text: value, line });
      i = j + 1;
      continue;
    }
    const number = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(rest);
    if (number) {
      out.push({ kind: 'number', text: number[0], line });
      i += number[0].length;
      continue;
    }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
    if (name) {
      out.push({ kind: 'name', text: name[0], line });
      i += name[0].length;
      continue;
    }
    const op = OPERATORS.find((candidate) => rest.startsWith(candidate));
    if (!op) throw new ScriptError(`unexpected character ${ch}`, line);
    out.push({ kind: 'op', text: op, line });
    i += op.length;
  }
}
