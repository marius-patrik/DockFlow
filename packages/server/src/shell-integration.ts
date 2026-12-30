import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/**
 * Shell integration injection for local terminals (contract
 * `.agents/notes/plans/vscode-terminal-profiles.md`): prompt hooks emit
 * OSC 633 `D;<exit>` / `A` / `P;Cwd=<cwd>` so the panel can show the
 * working directory and last exit status; zsh/fish preexec hooks also
 * emit `E;<command>` (backslash and `;` escaped) for command history
 * and command blocks. Generated init files live in a per-session temp
 * dir the caller removes on socket close.
 */
export interface ShellIntegrationLaunch {
  /** Extra argv inserted before `-i`. */
  args: string[];
  env: Record<string, string>;
  cleanup: () => void;
}

const BASH_HOOK = `
__dockflow_shell_integration() {
  local __dockflow_status=$?
  printf '\\033]633;D;%s\\007\\033]633;A\\007\\033]633;P;Cwd=%s\\007' "$__dockflow_status" "$PWD"
}
case ";$PROMPT_COMMAND;" in
  *";__dockflow_shell_integration;"*) ;;
  *) PROMPT_COMMAND="__dockflow_shell_integration\${PROMPT_COMMAND:+;$PROMPT_COMMAND}" ;;
esac
`;

const ZSH_HOOK = `
__dockflow_shell_integration() {
  local __dockflow_status=$?
  printf '\\033]633;D;%s\\007\\033]633;A\\007\\033]633;P;Cwd=%s\\007' "$__dockflow_status" "$PWD"
}
__dockflow_shell_integration_preexec() {
  local __dockflow_cmd=\${1//\\\\/\\\\\\\\}
  __dockflow_cmd=\${__dockflow_cmd//;/\\\\x3b}
  printf '\\033]633;E;%s\\007' "$__dockflow_cmd"
}
autoload -Uz add-zsh-hook
add-zsh-hook precmd __dockflow_shell_integration
add-zsh-hook preexec __dockflow_shell_integration_preexec
`;

const FISH_HOOK =
  'function __dockflow_shell_integration --on-event fish_prompt; ' +
  'printf "\\033]633;D;%s\\007\\033]633;A\\007\\033]633;P;Cwd=%s\\007" $status $PWD; end; ' +
  'function __dockflow_shell_integration_preexec --on-event fish_preexec; ' +
  'set -l __dockflow_cmd (string replace -a "\\\\" "\\\\\\\\" -- $argv[1] | string replace -a ";" "\\x3b"); ' +
  'printf "\\033]633;E;%s\\007" $__dockflow_cmd; end';

export function shellIntegrationLaunch(shell: string): ShellIntegrationLaunch {
  const env: Record<string, string> = { DOCKFLOW_SHELL_INTEGRATION: '1' };
  const base = path.basename(shell);
  if (base !== 'bash' && base !== 'zsh' && base !== 'fish') {
    return { args: [], env, cleanup: () => {} };
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-shell-integration-'));
  const cleanup = () => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Temp dir already gone; nothing to clean.
    }
  };
  try {
    if (base === 'bash') {
      const initFile = path.join(dir, 'bashrc');
      writeFileSync(initFile, '[ -f "$HOME/.bashrc" ] && . "$HOME/.bashrc"\n' + BASH_HOOK, 'utf8');
      return { args: ['--init-file', initFile], env, cleanup };
    }
    if (base === 'zsh') {
      writeFileSync(
        path.join(dir, '.zshrc'),
        '[ -f "$HOME/.zshenv" ] && . "$HOME/.zshenv"\n' +
          '[ -f "$HOME/.zshrc" ] && . "$HOME/.zshrc"\n' +
          ZSH_HOOK,
        'utf8',
      );
      return { args: [], env: { ...env, ZDOTDIR: dir }, cleanup };
    }
    cleanup();
    return { args: ['--init-command', FISH_HOOK], env, cleanup: () => {} };
  } catch {
    cleanup();
    return { args: [], env, cleanup: () => {} };
  }
}

/** Validate the `args` WS query param: JSON string array, capped. */
export function parseTerminalArgsParam(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((arg): arg is string => typeof arg === 'string' && !arg.includes('\0'))
      .slice(0, 16)
      .map((arg) => arg.slice(0, 256));
  } catch (error) {
    ignoreCaughtError(
      'parse terminal args param in shell integration',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return [];
  }
}
