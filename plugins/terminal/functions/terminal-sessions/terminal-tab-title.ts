import { cwdBasename } from '@dockflow/lib/terminal-sessions/cwd-basename';

export type TerminalTabTitleMode = 'name' | 'name-cwd' | 'cwd';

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
