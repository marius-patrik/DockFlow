/** Repository settings page carrying the Social preview section. */
export function socialPreviewSettingsUrl(
  owner: string,
  repo: string,
  hostname = 'github.com',
): string {
  return `https://${hostname}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/settings`;
}
