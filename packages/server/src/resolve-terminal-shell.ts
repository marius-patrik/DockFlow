/**
 * Local terminal shell resolution. The requested shell comes from the
 * terminal.shell setting / profile and is allowlisted to known shells;
 * the default is platform-correct — PowerShell on Windows, where a
 * bare `bash` resolves to the WSL launcher (C:\Windows\system32\
 * bash.exe) and hangs with no prompt when no distro answers
 * (desktop verify 2026-12-29). Interactive flags are shell-specific:
 * POSIX shells take `-i`, PowerShell/cmd are interactive on a TTY
 * already and reject unknown flags.
 */
export interface TerminalShell {
  shell: string;
  interactiveArgs: string[];
}

const POSIX_SHELLS = new Set(['bash', 'zsh', 'fish', 'sh']);
const WINDOWS_SHELLS = new Set(['powershell', 'pwsh', 'cmd']);

function shellBase(shell: string): string {
  const base = shell.split(/[\\/]/).pop() ?? shell;
  return base.replace(/\.exe$/i, '').toLowerCase();
}

function isAllowlisted(requested: string): boolean {
  if (/^\/(bin|usr\/bin)\/[a-z0-9_-]+$/.test(requested)) return true;
  const base = shellBase(requested);
  if (POSIX_SHELLS.has(base) || WINDOWS_SHELLS.has(base)) {
    // Bare name or a path to that shell; no other executables.
    return /^[a-z0-9_\\/:. -]+$/i.test(requested);
  }
  return false;
}

export function resolveTerminalShell(input: {
  requested: string | undefined;
  platform: string;
  envShell: string | undefined;
}): TerminalShell {
  const shell =
    input.requested && isAllowlisted(input.requested)
      ? input.requested
      : input.platform === 'win32'
        ? 'powershell.exe'
        : (input.envShell ?? 'bash');
  const base = shellBase(shell);
  return {
    shell,
    interactiveArgs: POSIX_SHELLS.has(base) ? ['-i'] : [],
  };
}
