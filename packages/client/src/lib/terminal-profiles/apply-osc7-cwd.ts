import type { ShellIntegrationState } from './shell-integration-state';

/** Fold one OSC 7 payload (`file://host/path`) into the state. */
export function applyOsc7Cwd(state: ShellIntegrationState, payload: string): ShellIntegrationState {
  const match = /^file:\/\/[^/]*(\/.*)$/.exec(payload);
  if (!match?.[1]) return state;
  let cwd = match[1];
  try {
    cwd = decodeURIComponent(cwd);
  } catch {
    // Keep the raw path when percent-decoding fails.
  }
  return { ...state, cwd };
}
