import { buildSearchRegex } from './build-search-regex';
import type { WorkspaceSearchOptions } from './search-options';

/**
 * Replace every match in `content`. Regex mode honours $1/$& capture
 * references (VS Code semantics); fixed-string mode inserts the
 * replacement literally. Returns the new content and match count.
 */
export function applyReplacement(
  content: string,
  query: string,
  replacement: string,
  options: WorkspaceSearchOptions,
): { content: string; count: number } {
  const regex = buildSearchRegex(query, options);
  let count = 0;
  const next = content.replace(regex, (...args: unknown[]) => {
    count += 1;
    if (!options.regex) return replacement;
    const groups = args.slice(1, -2) as (string | undefined)[];
    const whole = args[0] as string;
    return replacement.replace(/\$(\$|&|\d{1,2})/g, (_match, ref: string) => {
      if (ref === '$') return '$';
      if (ref === '&') return whole;
      return groups[Number(ref) - 1] ?? '';
    });
  });
  return { content: next, count };
}
