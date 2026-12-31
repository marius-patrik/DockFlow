import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isShareToken } from '@dockflow/lib/is-share-token';
import { parseTimestamp } from '@dockflow/lib/parse-timestamp';

/** Extract { token, startSec } from a pasted link or bare token. */
export function parseShareLink(value: string): { token: string; startSec: number } | null {
  const text = value.trim();
  if (!text) return null;
  if (isShareToken(text)) return { token: text, startSec: 0 };
  try {
    const url = new URL(text, 'http://dockflow.local');
    const token = url.searchParams.get('musicShare') ?? '';
    if (!isShareToken(token)) return null;
    const t = url.searchParams.get('t');
    return { token, startSec: t ? (parseTimestamp(t) ?? 0) : 0 };
  } catch (error) {
    ignoreCaughtError('parse share link', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
}
