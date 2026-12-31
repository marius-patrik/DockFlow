import { SPECIAL_CLASSES } from '@dockflow/lib/document/find-replace';
import { escapeRegExp } from '@dockflow/lib/document/find-replace-escape-reg-exp';

/** Plain (non-wildcard) search text with ^ codes expanded. */
export function plainToRegExpSource(query: string): string {
  let out = '';
  for (let i = 0; i < query.length; i++) {
    const ch = query[i] as string;
    const next = query[i + 1];
    if (ch === '^' && next !== undefined && SPECIAL_CLASSES[next]) {
      out += SPECIAL_CLASSES[next];
      i++;
    } else {
      out += escapeRegExp(ch);
    }
  }
  return out;
}
