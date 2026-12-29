export type TerminalTabTitleMode = 'name' | 'name-cwd' | 'cwd';

/** Basename of a cwd for tab titles; `/` stays `/`, trailing slashes go. */
export function cwdBasename(cwd: string): string {
  const trimmed = cwd.replace(/\/+$/, '');
  if (!trimmed) return '/';
  return trimmed.split('/').pop() ?? trimmed;
}

/**
 * Terminal tab title from the `terminal.tabTitle` setting: the session
 * name (profile name or "Terminal", numbered from the second session),
 * optionally joined with the cwd basename once shell integration (or a
 * native OSC 7) reports one. Unknown modes resolve to `name-cwd`.
 */
export function terminalTabTitle(input: {
  baseName: string;
  sessionNumber: number | null;
  cwd: string | null;
  mode: unknown;
}): string {
  const name =
    input.sessionNumber !== null && input.sessionNumber >= 2
      ? `${input.baseName} ${input.sessionNumber}`
      : input.baseName;
  const mode: TerminalTabTitleMode =
    input.mode === 'name' || input.mode === 'cwd' ? input.mode : 'name-cwd';
  if (!input.cwd || mode === 'name') return name;
  const cwd = cwdBasename(input.cwd);
  return mode === 'cwd' ? cwd : `${name} · ${cwd}`;
}
