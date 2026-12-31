import { type GoToLineParse, parseGoToLine } from './parse-go-to-line';

/**
 * Quick-open input parse (VS Code Ctrl+P, parity §18): a prefix at
 * position 0 selects the mode — `>` commands, `@` editor symbols
 * (`@:` groups by category), `:` go to line/column, `task ` run task,
 * `?` prefix help — and anything else is a fuzzy file query. The
 * `task` prefix needs its trailing space so file names like
 * `taskforce.ts` and a bare `task` stay file searches. A prefix after
 * leading whitespace is file text, matching VS Code. The returned
 * query has the prefix stripped and surrounding whitespace trimmed,
 * ready for the mode's own search.
 */
export type QuickOpenQuery =
  | { mode: 'files' | 'commands' | 'tasks' | 'help'; query: string }
  | { mode: 'symbols'; query: string; groupByCategory: boolean }
  | { mode: 'line'; query: string; target: GoToLineParse };

export function parseQuickOpenQuery(input: string): QuickOpenQuery {
  if (input.startsWith('>')) return { mode: 'commands', query: input.slice(1).trim() };
  if (input.startsWith('@:')) {
    return { mode: 'symbols', query: input.slice(2).trim(), groupByCategory: true };
  }
  if (input.startsWith('@')) {
    return { mode: 'symbols', query: input.slice(1).trim(), groupByCategory: false };
  }
  if (input.startsWith(':')) {
    const query = input.slice(1).trim();
    return { mode: 'line', query, target: parseGoToLine(query) };
  }
  if (input.startsWith('?')) return { mode: 'help', query: input.slice(1).trim() };
  if (/^task[ \t]/.test(input)) return { mode: 'tasks', query: input.slice(4).trim() };
  return { mode: 'files', query: input.trim() };
}
