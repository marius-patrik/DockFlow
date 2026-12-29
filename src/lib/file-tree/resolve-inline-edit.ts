import { validateFileEntryName } from './validate-file-entry-name';

export type InlineEditVerdict =
  { ok: true; name: string; unchanged: boolean } | { ok: false; error: string };

/**
 * Inline create/rename verdict: trims, validates with the shared
 * name rules, and flags a rename that changes nothing so the caller
 * closes the editor without a pointless mutation (or undo toast).
 */
export function resolveInlineEdit(value: string, originalName?: string): InlineEditVerdict {
  const name = value.trim();
  const error = validateFileEntryName(name);
  if (error) return { ok: false, error };
  return { ok: true, name, unchanged: originalName !== undefined && name === originalName };
}
