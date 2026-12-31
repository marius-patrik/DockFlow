/** Basename of a cwd for tab titles; `/` stays `/`, trailing slashes go. */
export function cwdBasename(cwd: string): string {
  const trimmed = cwd.replace(/\/+$/, '');
  if (!trimmed) return '/';
  return trimmed.split('/').pop() ?? trimmed;
}
