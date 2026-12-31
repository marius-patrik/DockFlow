import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { QueryHistoryStorage } from './query-history-storage';

export function defaultStorage(): QueryHistoryStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open query history storage',
      error,
      'private-mode storage refusal leaves query history in-memory only',
    );
    return null;
  }
}
