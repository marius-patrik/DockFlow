export interface ShellIntegrationState {
  cwd: string | null;
  lastExitCode: number | null;
  promptSeen: boolean;
  /** Last command line reported by OSC 633 `E` (preexec), unescaped. */
  lastCommand: string | null;
}

export const EMPTY_SHELL_INTEGRATION_STATE: ShellIntegrationState = {
  cwd: null,
  lastExitCode: null,
  promptSeen: false,
  lastCommand: null,
};
export { applyOsc7Cwd } from './apply-osc7-cwd';
export { applyShellIntegrationOsc } from './apply-shell-integration-osc';
