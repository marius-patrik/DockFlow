/** Username from a postgres connection URL; never returns the password. */
export function connectionUrlUser(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const user = decodeURIComponent(new URL(url).username);
    return user || null;
  } catch {
    return null;
  }
}
