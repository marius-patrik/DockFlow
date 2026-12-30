export function cadBranchNameError(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Branch name is required';
  if (trimmed.length > 80) return 'Branch name is too long (80 characters max)';
  if (/[\s~^:?*[\\]/.test(trimmed) || trimmed.includes('..') || trimmed.endsWith('.lock')) {
    return 'Branch name contains characters that are not allowed';
  }
  if (trimmed === 'main') return 'Branch name "main" is the default branch';
  return null;
}
