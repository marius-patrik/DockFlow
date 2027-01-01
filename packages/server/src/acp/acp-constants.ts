export const ROOT = process.cwd();
export const MAX_READ_BYTES = 1024 * 1024;
export const MAX_WRITE_BYTES = 2_000_000;
export const EVENT_BUFFER_CAP = 1000;
export const PERMISSION_TIMEOUT_MS = 10 * 60 * 1000;
export const TERMINAL_TIMEOUT_MS = 5 * 60 * 1000;
/** Agent stdout: one NDJSON line may not exceed this (runaway guard). */
export const MAX_AGENT_LINE_BYTES = 8 * 1024 * 1024;

export const START_TIMEOUT_MS = 30_000;

/**
 * Provider API keys passed to agent subprocesses, on top of the
 * canonical host-user allowlist in `../terminal-env.ts` (which owns
 * PATH/HOME and the Windows variables; do not restate them here).
 */
export const AGENT_ENV_ALLOWLIST = [
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'GEMINI_API_KEY',
] as const;
