import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { InviteStorage } from './pending-invite-token';

export function defaultStorage(): InviteStorage | null {
  try {
    return window.sessionStorage;
  } catch (error) {
    ignoreCaughtError(
      'open invite storage',
      error,
      'private-mode session storage refusal drops the pending invite',
    );
    return null;
  }
}
