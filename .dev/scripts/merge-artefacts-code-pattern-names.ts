import { IDENT } from './merge-artefacts-code';
import { splitTopLevel } from './merge-artefacts-code-split-top-level';

/** Binding names inside a destructuring pattern body (masked text). */
export function patternNames(body: string): string[] {
  const names: string[] = [];
  for (const rawPart of splitTopLevel(body)) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.startsWith('...')) {
      const name = part.slice(3).trim().split(/[\s=]/)[0]!;
      if (IDENT.test(name)) names.push(name);
      continue;
    }
    // `key: binding` — the binding is after the first top-level colon;
    // a nested pattern there recurses.
    let depth = 0;
    let colon = -1;
    for (let i = 0; i < part.length; i++) {
      const ch = part[i]!;
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      else if (ch === ':' && depth === 0) {
        colon = i;
        break;
      }
    }
    const binding = (colon >= 0 ? part.slice(colon + 1) : part).trim();
    if (binding.startsWith('{') || binding.startsWith('[')) {
      const close = binding.startsWith('{') ? binding.lastIndexOf('}') : binding.lastIndexOf(']');
      names.push(...patternNames(binding.slice(1, close > 0 ? close : undefined)));
    } else {
      const name = binding.split(/[\s=:]/)[0]!;
      if (IDENT.test(name)) names.push(name);
    }
  }
  return names;
}
