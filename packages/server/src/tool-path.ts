/**
 * Managed-tool binary resolution for anyone's install (row 102): no
 * hardcoded user/home and no assumed repo depth. Candidates, in
 * order: $DOCKFLOW_TOOLS_DIR, <repo>/tools (writable on every host —
 * the Windows host installs there), tools beside the workspace that
 * contains this repo (<workspace>/tools, repo at
 * <workspace>/projects/dockflow — also works under systemd with no
 * HOME), $HOME/workspace/tools, ~/.dockflow/tools. Windows binaries
 * carry .exe; a bare name falls back to PATH.
 */
export interface ToolPathEnv {
  toolsDir?: string | undefined;
  home?: string | undefined;
  repoDir?: string | undefined;
  platform?: string | undefined;
}
