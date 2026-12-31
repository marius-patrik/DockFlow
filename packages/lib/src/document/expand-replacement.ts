import type { DocumentFindMatch } from '@dockflow/lib/document/find-replace';

/**
 * Expand a replacement template for one match: ^& is the found
 * text, ^p/^t/^l paragraph/tab/line-break, ^^ a caret, and \1…\9
 * the wildcard capture groups (Word syntax).
 */
export function expandReplacement(template: string, match: DocumentFindMatch): string {
  let out = '';
  for (let i = 0; i < template.length; i++) {
    const ch = template[i] as string;
    const next = template[i + 1];
    if (ch === '^' && next !== undefined) {
      if (next === '&') out += match.text;
      else if (next === 'p' || next === 'l' || next === 'n' || next === 'm') out += '\n';
      else if (next === 't') out += '\t';
      else if (next === '^') out += '^';
      else out += `^${next}`;
      i++;
    } else if (ch === '\\' && next !== undefined && /[1-9]/.test(next)) {
      out += match.groups[Number(next) - 1] ?? '';
      i++;
    } else {
      out += ch;
    }
  }
  return out;
}
