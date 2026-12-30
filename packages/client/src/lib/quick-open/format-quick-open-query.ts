import type { QuickOpenMode } from './quick-open-prefixes';

/**
 * Inverse of parseQuickOpenQuery: the input text that opens quick
 * open in a mode with a query already typed — what Ctrl+Shift+P
 * (`> `), Ctrl+Shift+O (`@`), Ctrl+G (`:`) and the run-task command
 * (`task `) prefill. A files query that itself starts with a prefix
 * character cannot be represented unescaped, exactly as in VS Code.
 */
export function formatQuickOpenQuery(
  mode: QuickOpenMode,
  query: string,
  options?: { groupByCategory?: boolean },
): string {
  switch (mode) {
    case 'files':
      return query;
    case 'commands':
      return `> ${query}`;
    case 'symbols':
      return options?.groupByCategory ? `@:${query}` : `@${query}`;
    case 'line':
      return `:${query}`;
    case 'tasks':
      return `task ${query}`;
    case 'help':
      return `?${query}`;
  }
}
