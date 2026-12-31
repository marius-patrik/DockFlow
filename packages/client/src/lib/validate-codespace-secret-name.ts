/** Codespaces secret names follow Actions rules. */
export function validateCodespaceSecretName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Secret name is required.';
  if (trimmed.length > 255) return 'Secret name is too long.';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed)) {
    return 'Secret names may contain letters, digits and underscores, and must not start with a digit.';
  }
  if (/^GITHUB_/i.test(trimmed)) return 'Secret names must not start with GITHUB_.';
  return null;
}
