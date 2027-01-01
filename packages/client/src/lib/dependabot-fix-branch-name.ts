export function dependabotFixBranchName(packageName: string, patchedVersion: string): string {
  // Git ref rules: no `..`, no component starting/ending with `.`, no
  // trailing `.lock` — collapse dot runs and strip edge punctuation, also
  // after truncating (truncation itself can create a trailing dot/.lock).
  let slug = `${packageName}-${patchedVersion}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80)
    .replace(/[-.]+$/g, '');
  while (slug.endsWith('.lock')) slug = slug.slice(0, -'.lock'.length).replace(/[-.]+$/g, '');
  return `dockflow/dependabot-${slug || 'fix'}`;
}
