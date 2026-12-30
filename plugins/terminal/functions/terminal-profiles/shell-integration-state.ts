import type { ShellIntegrationState } from './shell-integration-state';
import { unescapeOsc633Command } from '../unescape-osc633-command';

/**
 * Fold one OSC 633 payload (the part after `633;`) into the state.
 * `A` = prompt start, `D;<exit>` = command finished, `P;Cwd=<path>` =
 * working directory, `E;<command>` = command line about to run. The
 * first `D` before any prompt is ignored: the hook fires it on the
 * first prompt when no command has run yet.
 */
export function applyShellIntegrationOsc(
  state: ShellIntegrationState,
  payload: string,
): ShellIntegrationState {
  if (payload === 'A' || payload.startsWith('A;')) {
    return state.promptSeen ? state : { ...state, promptSeen: true };
  }
  if (payload === 'D' || payload.startsWith('D;')) {
    if (!state.promptSeen) return state;
    const raw = payload.slice(2);
    const exit = raw === '' ? 0 : Number.parseInt(raw, 10);
    return { ...state, lastExitCode: Number.isNaN(exit) ? null : exit };
  }
  if (payload.startsWith('P;Cwd=')) {
    const cwd = payload.slice('P;Cwd='.length);
    return cwd ? { ...state, cwd } : state;
  }
  if (payload.startsWith('E;')) {
    const command = unescapeOsc633Command(payload.slice(2)).trim();
    return command ? { ...state, lastCommand: command } : state;
  }
  return state;
}
export type { ShellIntegrationState } from '../shell-integration-state';
