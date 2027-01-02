import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { AGENT_DRAFTS_STORAGE_KEY } from './agent-draft-types';

/**
 * Account-scoped storage key: an account switch never surfaces the
 * previous account's drafts (.agents/requirements/ux-phase27.md).
 */
export function agentDraftsStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey(AGENT_DRAFTS_STORAGE_KEY)
    : accountMirrorKey(AGENT_DRAFTS_STORAGE_KEY, userId);
}
