import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ImportSource } from '@dockflow/lib/github-discovery';
import { isPrivateHostname } from '@dockflow/lib/is-private-hostname';

/**
 * Validate an external git source URL for repository import. HTTPS
 * only, no embedded credentials (they travel via askpass env), no
 * private hosts, default port only. Returns null + reason via throw
 * message in `parseImportSourceOrThrow` callers; here null = invalid.
 */
export function parseImportSource(raw: string): ImportSource | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch (error) {
    ignoreCaughtError(
      'parse import source',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  if (!url.hostname.includes('.') || isPrivateHostname(url.hostname)) return null;
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const last = decodeURIComponent(segments[segments.length - 1] ?? '');
  const suggestedName = last
    .replace(/\.git$/i, '')
    .replace(/[^A-Za-z0-9_.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  if (!suggestedName || suggestedName === '.' || suggestedName === '..') return null;
  url.search = '';
  url.hash = '';
  return { url: url.toString(), hostname: url.hostname, suggestedName };
}
