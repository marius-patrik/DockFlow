import type { AgentErrorState } from './agent-view';

export function parseAgentError(error: Error): AgentErrorState {
  try {
    const parsed = JSON.parse(error.message) as { error?: string | undefined; message?: string };
    if (parsed && typeof parsed === 'object' && (parsed.error || parsed.message)) {
      return { code: parsed.error, message: parsed.message ?? parsed.error ?? error.message };
    }
  } catch {
    // Plain error message.
  }
  return { message: error.message };
}
