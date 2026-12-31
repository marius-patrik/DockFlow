import {
  GO_TO_TARGETS,
  type GoToRequest,
  type GoToTarget,
} from '@dockflow/lib/document/find-replace';

/**
 * Parse a Go To entry the way Word accepts it: a bare number is a
 * page, `+3` / `-2` move relative pages, and `heading 2`,
 * `table 1`, `bookmark intro` name the target kind. A known kind
 * word alone means "next one".
 */
export function parseGoTo(input: string, fallback: GoToTarget = 'page'): GoToRequest | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;
  const relative = /^([+-])(\d+)$/.exec(trimmed);
  if (relative) {
    const amount = Number(relative[2]) * (relative[1] === '-' ? -1 : 1);
    return { target: fallback, value: null, relative: amount };
  }
  if (/^\d+$/.test(trimmed)) {
    return { target: fallback, value: trimmed, relative: null };
  }
  const named = /^([a-z]+)\s*(.*)$/.exec(trimmed);
  if (named) {
    const kind = GO_TO_TARGETS.find((target) => target === named[1] || `${target}s` === named[1]);
    if (kind) {
      const rest = (named[2] ?? '').trim();
      const rel = /^([+-])(\d+)$/.exec(rest);
      if (rel) {
        return {
          target: kind,
          value: null,
          relative: Number(rel[2]) * (rel[1] === '-' ? -1 : 1),
        };
      }
      return { target: kind, value: rest || null, relative: null };
    }
  }
  // Anything else is a bookmark name (Word's most forgiving target).
  return { target: 'bookmark', value: input.trim(), relative: null };
}
