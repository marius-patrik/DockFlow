/** Profile page carrying "Customize your pins" (org: profile settings). */
export function pinnedItemsProfileUrl(login: string, hostname = 'github.com'): string {
  return `https://${hostname}/${encodeURIComponent(login)}`;
}
