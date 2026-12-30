import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/**
 * Milestone once (UX §3): celebratory moments fire once per account,
 * then stay quiet — the seen list is account-scoped so one account's
 * milestones never suppress (or leak into) another's.
 */
export interface MilestoneStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

const BASE_KEY = 'dockflow:milestones';

function milestoneKey(): string {
  return accountMirrorKey(BASE_KEY);
}

export function claimMilestone(id: string, storage?: MilestoneStorage): boolean {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return false;
  let seen: string[] = [];
  try {
    const parsed: unknown = JSON.parse(store.getItem(milestoneKey()) ?? '[]');
    if (Array.isArray(parsed)) seen = parsed.filter((v): v is string => typeof v === 'string');
  } catch (error) {
    ignoreCaughtError(
      'parse seen milestones',
      error,
      'junk storage reads as no milestones seen yet',
    );
    seen = [];
  }
  if (seen.includes(id)) return false;
  try {
    store.setItem(milestoneKey(), JSON.stringify([...seen, id].slice(-50)));
  } catch (error) {
    ignoreCaughtError(
      'record seen milestone',
      error,
      'private-mode storage refusal means the milestone simply does not fire',
    );
    return false;
  }
  return true;
}
