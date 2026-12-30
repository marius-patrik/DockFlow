import { bracketDepth } from './bracket-depth';
import type { Token } from './script-types';
import { stripComment } from './strip-comment';
import { tokenizeLine } from './tokenize-line';

export function tokenize(source: string): Token[] {
  const out: Token[] = [];
  const indents = [0];
  const rawLines = source.split('\n');
  let pending = '';
  let pendingLine = 1;
  let pendingIndent = 0;
  const flush = () => {
    if (!pending.trim()) return;
    const indent = pendingIndent;
    if (indent > (indents[indents.length - 1] as number)) {
      indents.push(indent);
      out.push({ kind: 'indent', text: '', line: pendingLine });
    } else {
      while (indent < (indents[indents.length - 1] as number)) {
        indents.pop();
        out.push({ kind: 'dedent', text: '', line: pendingLine });
      }
    }
    tokenizeLine(pending, pendingLine, out);
    out.push({ kind: 'newline', text: '', line: pendingLine });
    pending = '';
  };
  rawLines.forEach((raw, index) => {
    const stripped = stripComment(raw);
    if (!pending && !stripped.trim()) return;
    if (!pending) {
      pendingLine = index + 1;
      pendingIndent = /^[ ]*/.exec(stripped.replace(/\t/g, '    '))?.[0].length ?? 0;
    }
    pending += (pending ? ' ' : '') + stripped.trim();
    if (bracketDepth(pending) <= 0 && !pending.endsWith('\\')) flush();
    else pending = pending.replace(/\\$/, '');
  });
  flush();
  while (indents.length > 1) {
    indents.pop();
    out.push({ kind: 'dedent', text: '', line: rawLines.length });
  }
  out.push({ kind: 'eof', text: '', line: rawLines.length });
  return out;
}
