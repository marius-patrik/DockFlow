/**
 * Shell integration injection for local terminals (contract
 * `.agents/requirements/vscode-terminal-profiles.md`): prompt hooks emit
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

export const BASH_HOOK = `
__dockflow_shell_integration() {
  local __dockflow_status=$?
  printf '\\033]633;D;%s\\007\\033]633;A\\007\\033]633;P;Cwd=%s\\007' "$__dockflow_status" "$PWD"
}
case ";$PROMPT_COMMAND;" in
  *";__dockflow_shell_integration;"*) ;;
  *) PROMPT_COMMAND="__dockflow_shell_integration\${PROMPT_COMMAND:+;$PROMPT_COMMAND}" ;;
esac
`;

export const ZSH_HOOK = `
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

export const FISH_HOOK =
  'function __dockflow_shell_integration --on-event fish_prompt; ' +
  'printf "\\033]633;D;%s\\007\\033]633;A\\007\\033]633;P;Cwd=%s\\007" $status $PWD; end; ' +
  'function __dockflow_shell_integration_preexec --on-event fish_preexec; ' +
  'set -l __dockflow_cmd (string replace -a "\\\\" "\\\\\\\\" -- $argv[1] | string replace -a ";" "\\x3b"); ' +
  'printf "\\033]633;E;%s\\007" $__dockflow_cmd; end';
