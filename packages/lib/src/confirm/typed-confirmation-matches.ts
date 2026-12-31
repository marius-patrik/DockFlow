/**
 * Typed confirmation for irreversible actions (UX §12): the action
 * arms only when the typed text matches the required phrase exactly
 * (trimmed, case-sensitive — the phrase is a name, not a password).
 */
export function typedConfirmationMatches(required: string | undefined, typed: string): boolean {
  if (!required) return true;
  return typed.trim() === required.trim() && required.trim().length > 0;
}
