import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/** Username from a postgres connection URL; never returns the password. */
export function connectionUrlUser(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const user = decodeURIComponent(new URL(url).username);
    return user || null;
  } catch (error) {
    ignoreCaughtError(
      'connection url user',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return null;
  }
}
