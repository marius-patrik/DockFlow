/**
 * Quick-open prefix catalogue (VS Code Ctrl+P, parity §18): the mode a
 * leading prefix selects, as data so the `?` help list, the parser and
 * any profile keymap all read the same table. Files is the unprefixed
 * default. General shell mechanism — prefixes are catalogue entries,
 * not a VS Code special case in the palette.
 */
export type QuickOpenMode = 'files' | 'commands' | 'symbols' | 'line' | 'tasks' | 'help';

export interface QuickOpenPrefix {
  mode: QuickOpenMode;
  /** Exact leading text that selects the mode ('' = unprefixed default). */
  prefix: string;
  label: string;
  detail: string;
}

export const QUICK_OPEN_PREFIXES: readonly QuickOpenPrefix[] = [
  {
    mode: 'files',
    prefix: '',
    label: 'Go to File',
    detail: 'Fuzzy file search, recent editors first',
  },
  { mode: 'commands', prefix: '>', label: 'Show All Commands', detail: 'Run a command by name' },
  {
    mode: 'symbols',
    prefix: '@',
    label: 'Go to Symbol in Editor',
    detail: '@: groups symbols by category',
  },
  {
    mode: 'line',
    prefix: ':',
    label: 'Go to Line/Column',
    detail: ':line or :line:column in the active editor',
  },
  { mode: 'tasks', prefix: 'task ', label: 'Run Task', detail: 'Run a workspace task by name' },
  { mode: 'help', prefix: '?', label: 'Help', detail: 'List the quick-open prefixes' },
];
