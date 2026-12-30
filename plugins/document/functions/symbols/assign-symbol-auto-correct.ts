import type { AutoCorrectOptions } from '../autocorrect';

/**
 * Word's "AutoCorrect:" field in the Symbol dialog: assign a typed
 * sequence to a symbol through the existing replacements store.
 */
export function assignSymbolAutoCorrect(
  options: AutoCorrectOptions,
  sequence: string,
  char: string,
): { ok: true; options: AutoCorrectOptions } | { ok: false; error: string } {
  const key = sequence.trim();
  if (!key) return { ok: false, error: 'Enter the text to replace.' };
  if (/\s/.test(key)) return { ok: false, error: 'AutoCorrect text cannot contain spaces.' };
  if (key.length > 32) return { ok: false, error: 'AutoCorrect text is too long.' };
  if (!char) return { ok: false, error: 'Choose a symbol first.' };
  return {
    ok: true,
    options: { ...options, replacements: { ...options.replacements, [key]: char } },
  };
}
