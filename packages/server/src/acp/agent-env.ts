import { buildTerminalEnv } from '../terminal-env';
import { AGENT_ENV_ALLOWLIST } from './acp-constants';

/**
 * Agent subprocess environment: the canonical host-user allowlist
 * (`terminal-env.ts`, platform-complete) plus the provider API keys
 * agents are explicitly given. A hand-maintained parallel list here
 * was POSIX-only and broke installed-app resolution on Windows the
 * same way the terminal list did.
 */
export function agentEnv(): Record<string, string> {
  const env = buildTerminalEnv();
  for (const key of AGENT_ENV_ALLOWLIST) {
    const value = process.env[key];
    if (value) env[key] = value;
  }
  return env;
}
