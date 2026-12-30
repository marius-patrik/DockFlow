/**
 * The validly declared `@stryker-mutator/core` version spec, or null.
 *
 * Both dependency sections are checked independently: an empty or
 * blank devDependencies entry must not shadow a real dependencies
 * entry (the old `dev ?? deps` lookup did exactly that). Empty,
 * blank, non-string and unpinned (`*`, `latest`, `x`) specs are not
 * a declaration an approval could have covered, so they do not
 * count.
 */
export function mutationDependencyDeclared(packageJson: unknown): string | null {
  if (!packageJson || typeof packageJson !== 'object' || Array.isArray(packageJson)) {
    return null;
  }
  const pkg = packageJson as {
    devDependencies?: unknown;
    dependencies?: unknown;
  };
  for (const section of [pkg.devDependencies, pkg.dependencies]) {
    if (!section || typeof section !== 'object' || Array.isArray(section)) continue;
    const spec = (section as Record<string, unknown>)['@stryker-mutator/core'];
    if (typeof spec !== 'string') continue;
    const trimmed = spec.trim();
    if (!trimmed || ['*', 'latest', 'x', 'X'].includes(trimmed)) continue;
    return trimmed;
  }
  return null;
}

