import { WORKSPACE_NAME_MAX } from './workspace-ops';

/** Trimmed, length-capped name, or null when nothing usable remains. */
export function normalizeWorkspaceName(name: string): string | null {
  const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, WORKSPACE_NAME_MAX).trim();
  return trimmed.length > 0 ? trimmed : null;
}
