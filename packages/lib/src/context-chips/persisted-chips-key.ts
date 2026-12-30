import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { CONTEXT_CHIPS_STORAGE_KEY } from './persisted-chips-storage';

/** The current account's chip key; changes on account/server switch. */
export function persistedChipsKey(): string {
  return accountMirrorKey(CONTEXT_CHIPS_STORAGE_KEY);
}
