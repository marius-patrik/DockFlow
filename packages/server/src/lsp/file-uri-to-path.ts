import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/** file:// URI -> absolute path, or null for any other scheme. */
export function fileUriToPath(uri: string): string | null {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol !== 'file:') return null;
    return decodeURIComponent(parsed.pathname);
  } catch (error) {
    ignoreCaughtError(
      'file uri to path in file uri',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return null;
  }
}
