export function dependabotFixBranchName(packageName: string, patchedVersion: string): string {
  const slug = `${packageName}-${patchedVersion}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `dockflow/dependabot-${slug || 'fix'}`;
}
