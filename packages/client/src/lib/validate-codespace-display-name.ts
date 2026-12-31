export function validateCodespaceDisplayName(name: string | undefined): string | null {
  if (name === undefined || name.trim() === '') return null;
  if (name.trim().length > 48) return 'Display name must be at most 48 characters.';
  return null;
}
