export interface ShellIntegrationState {
  cwd: string | null;
  lastExitCode: number | null;
  promptSeen: boolean;
}

export const EMPTY_SHELL_INTEGRATION_STATE: ShellIntegrationState = {
  cwd: null,
  lastExitCode: null,
  promptSeen: false,
};

/**
 * Fold one OSC 633 payload (the part after `633;`) into the state.
 * `A` = prompt start, `D;<exit>` = command finished, `P;Cwd=<path>` =
 * working directory. The first `D` before any prompt is ignored: the
 * hook fires it on the first prompt when no command has run yet.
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
  return state;
}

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
