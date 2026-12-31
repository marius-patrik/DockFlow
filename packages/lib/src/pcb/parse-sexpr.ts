import { isList } from '@dockflow/lib/pcb/is-list';
import type { SExpr, SList } from '@dockflow/lib/pcb/sexpr';

export function parseSexpr(text: string): SList {
  let pos = 0;
  const fail = (message: string): never => {
    throw new Error(`s-expression parse error at ${pos}: ${message}`);
  };
  const skipSpace = () => {
    while (pos < text.length && /\s/.test(text[pos] as string)) pos++;
  };
  const parseNode = (): SExpr => {
    skipSpace();
    const ch = text[pos];
    if (ch === undefined) fail('unexpected end of input');
    if (ch === '(') {
      pos++;
      const items: SExpr[] = [];
      for (;;) {
        skipSpace();
        if (pos >= text.length) fail('unclosed list');
        if (text[pos] === ')') {
          pos++;
          return { kind: 'list', items };
        }
        items.push(parseNode());
      }
    }
    if (ch === ')') fail('unexpected )');
    if (ch === '"') {
      pos++;
      let value = '';
      while (pos < text.length && text[pos] !== '"') {
        if (text[pos] === '\\' && pos + 1 < text.length) {
          const next = text[pos + 1] as string;
          value += next === 'n' ? '\n' : next === 't' ? '\t' : next;
          pos += 2;
        } else {
          value += text[pos];
          pos++;
        }
      }
      if (pos >= text.length) fail('unclosed string');
      pos++;
      return { kind: 'string', value };
    }
    const start = pos;
    while (pos < text.length && !/[\s()]/.test(text[pos] as string)) pos++;
    return { kind: 'atom', value: text.slice(start, pos) };
  };
  const root = parseNode();
  skipSpace();
  if (pos < text.length) fail('trailing content after root node');
  if (!isList(root)) fail('root node is not a list');
  return root as SList;
}
