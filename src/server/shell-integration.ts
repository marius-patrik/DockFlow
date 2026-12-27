import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Shell integration injection for local terminals (contract
 * `docs/plans/vscode-terminal-profiles.md`): prompt hooks emit
 * OSC 633 `D;<exit>` / `A` / `P;Cwd=<cwd>` so the panel can show the
 * working directory and last exit status. Generated init files live
 * in a per-session temp dir the caller removes on socket close.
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
autoload -Uz add-zsh-hook
add-zsh-hook precmd __dockflow_shell_integration
`;

const FISH_HOOK =
  'function __dockflow_shell_integration --on-event fish_prompt; ' +
  'printf "\\033]633;D;%s\\007\\033]633;A\\007\\033]633;P;Cwd=%s\\007" $status $PWD; end';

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
  } catch {
    return [];
  }
}
