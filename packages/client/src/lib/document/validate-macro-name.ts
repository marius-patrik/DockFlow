/** Word macro naming: starts with a letter, letters/digits/underscore, ≤80. */
export function validateMacroName(name: string): string | null {
  if (!name) return 'Macro name is required';
  if (name.length > 80) return 'Macro name must be 80 characters or fewer';
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) {
    return 'Macro name must start with a letter and contain only letters, digits and underscores';
  }
  return null;
}
