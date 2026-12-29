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

/** Unescape an OSC 633 `E` command line: hooks escape `\` as `\\` and
 * `;` as `\x3b` (the VS Code shell-integration convention). */
export function unescapeOsc633Command(raw: string): string {
  return raw.replace(/\\x3b/g, ';').replace(/\\\\/g, '\\');
}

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
