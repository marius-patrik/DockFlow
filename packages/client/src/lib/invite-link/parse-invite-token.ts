import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { INVITE_TOKEN_PREFIX } from './pending-invite-token';

/** Extract an invite token from a pasted link or a bare token. */
export function parseInviteToken(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (value.startsWith(INVITE_TOKEN_PREFIX)) return value.split(/\s/)[0] ?? null;
  try {
    const url = new URL(value);
    const token = url.searchParams.get('invite')?.trim();
    return token?.startsWith(INVITE_TOKEN_PREFIX) ? token : null;
  } catch (error) {
    ignoreCaughtError(
      'parse invite token',
      error,
      'pasted text that is not a link carries no invite token',
    );
    return null;
  }
}
