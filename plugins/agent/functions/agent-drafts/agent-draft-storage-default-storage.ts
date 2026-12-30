import type { AgentDraftStorage } from './agent-draft-storage';

export function defaultStorage(): AgentDraftStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Accessing localStorage itself throws in some private/sandboxed contexts.
    return null;
  }
}
