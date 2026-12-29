/**
 * Token-creation page on the connected host, pre-scoped to what
 * Dockflow uses (classic tokens: repo, read:org, gist, workflow,
 * read:user, user:email, project — the device-flow scope set).
 */
export function githubPatCreateUrl(hostname: string): string {
  const scopes = 'repo,read:org,gist,workflow,read:user,user:email,project';
  return `https://${hostname}/settings/tokens/new?scopes=${encodeURIComponent(scopes)}&description=Dockflow`;
}
