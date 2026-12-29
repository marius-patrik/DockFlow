/** One finished command (Warp-style block): what ran, where, how it
 * ended, and the output lines captured from the terminal buffer. */
export interface CommandBlock {
  id: number;
  command: string;
  cwd: string | null;
  exitCode: number | null;
  startedAt: number;
  endedAt: number;
  /** Absolute buffer line of the prompt+command, for scroll-to. */
  startLine: number;
  output: string;
}

export interface CommandBlockTracking {
  blocks: CommandBlock[];
  /** Buffer line of the latest prompt (OSC 633 `A`). */
  promptLine: number | null;
  /** Command submitted since the prompt, awaiting its `D`. */
  pending: { command: string; cwd: string | null; startedAt: number } | null;
  nextId: number;
}

export const EMPTY_COMMAND_BLOCK_TRACKING: CommandBlockTracking = {
  blocks: [],
  promptLine: null,
  pending: null,
  nextId: 1,
};

export const COMMAND_BLOCK_LIMIT = 100;

export type CommandBlockEvent =
  | { type: 'prompt'; line: number }
  | { type: 'command'; command: string; cwd: string | null; at: number }
  | { type: 'finish'; exitCode: number | null; at: number; output: string };

/**
 * Fold shell-integration events into command blocks: `A` marks the
 * prompt line, a submitted command (input tracker / OSC 633 `E`) opens
 * a pending block, `D;<exit>` closes it with the output lines the
 * caller read from the buffer. A `D` with nothing pending (the first
 * prompt, an empty Enter) creates no block. Newest block first, capped.
 */
export function foldCommandBlock(
  state: CommandBlockTracking,
  event: CommandBlockEvent,
): CommandBlockTracking {
  if (event.type === 'prompt') return { ...state, promptLine: event.line };
  if (event.type === 'command') {
    const command = event.command.trim();
    if (!command) return state;
    // Tracker and OSC `E` report the same submission: keep the first.
    if (state.pending?.command === command) return state;
    return {
      ...state,
      pending: { command, cwd: event.cwd, startedAt: event.at },
    };
  }
  if (!state.pending) return state;
  const block: CommandBlock = {
    id: state.nextId,
    command: state.pending.command,
    cwd: state.pending.cwd,
    exitCode: event.exitCode,
    startedAt: state.pending.startedAt,
    endedAt: event.at,
    startLine: state.promptLine ?? 0,
    output: event.output.replace(/\s+$/, ''),
  };
  return {
    blocks: [block, ...state.blocks].slice(0, COMMAND_BLOCK_LIMIT),
    promptLine: state.promptLine,
    pending: null,
    nextId: state.nextId + 1,
  };
}
